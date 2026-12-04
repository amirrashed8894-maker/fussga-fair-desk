import { createWorker, type Worker } from "tesseract.js";

export type OcrProgress = { status: string; progress: number };

let workerPromise: Promise<Worker> | null = null;

function asset(path: string) {
  return new URL(path, window.location.origin + import.meta.env.BASE_URL).href;
}

export function getOcrWorker(onProgress?: (update: OcrProgress) => void) {
  if (!workerPromise) {
    workerPromise = createWorker("eng+ara", 1, {
      workerPath: asset("tesseract/worker.min.js"),
      workerBlobURL: false,
      corePath: asset("tesseract/tesseract-core-lstm.wasm.js"),
      langPath: asset("tessdata"),
      gzip: true,
      cacheMethod: "write",
      logger: (message) => {
        onProgress?.({
          status: String(message.status ?? ""),
          progress: typeof message.progress === "number" ? message.progress : 0,
        });
      },
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/** Real contact evidence only (an email/website, or a phone-like run of 7+ digits), so OCR noise like "+ 20" can't stop the rotation retries. */
function hasContactDetails(text: string) {
  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}|www\.|\.(com|net|org|eg|tr|ae|sa)\b/i.test(text)) return true;
  return (text.match(/\+?\d[\d\s().-]{5,}\d/g) ?? []).some((m) => (m.match(/\d/g) ?? []).length >= 7);
}

function score(text: string, confidence: number) {
  const letters = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  const contacts = hasContactDetails(text) ? 2 : 0;
  return confidence + Math.min(30, letters / 10) + contacts * 8;
}

export class OcrTimeoutError extends Error {
  constructor() { super("OCR timed out"); this.name = "OcrTimeoutError"; }
}

export const OCR_TIMEOUT_MS = 25000;

export async function terminateOcrWorker() {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  // If the worker itself never finished loading (stuck download), don't wait for it forever;
  // terminate it whenever it eventually resolves.
  const worker = await Promise.race([pending.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  if (worker) {
    await worker.terminate().catch(() => undefined);
  } else {
    void pending.then((w) => w.terminate()).catch(() => undefined);
  }
}

/** Start loading the OCR engine in the background (e.g. when the form opens) so capture is fast. */
export function warmUpOcr() {
  void getOcrWorker().catch(() => undefined);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new OcrTimeoutError()), Math.max(1000, ms));
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

/** Weak reading: little text, or low confidence without any contact detail. */
/** Structured contact: an email/website, or an international number starting with + (OCR noise rarely has these). */
function hasStructuredContact(text: string) {
  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}|www\.|\.(com|net|org|eg|tr|ae|sa)\b/i.test(text)) return true;
  return (text.match(/\+\d[\d\s().-]{6,}\d/g) ?? []).some((m) => (m.match(/\d/g) ?? []).length >= 8);
}

function isJunk(text: string, confidence: number) {
  const letters = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  if (letters < 12) return true;
  if (hasContactDetails(text)) return false;
  return confidence < 60;
}

/**
 * OCR a business card photo:
 * - downscale to <= 1600px, EXIF orientation, auto-crop the card if it is small in the scene
 * - one upright pass; rotation retries (90/270/180) ONLY if that pass is junk
 * - optional lower-part pass for a missed bottom address line
 * - overall timeout (default 40s): on timeout the worker is terminated and OcrTimeoutError thrown
 */
export async function recognizeCard(blob: Blob, onProgress?: (update: OcrProgress) => void, timeoutMs = OCR_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  try {
    return await withTimeout(recognizeInner(blob, onProgress, deadline), timeoutMs);
  } catch (error) {
    if (error instanceof OcrTimeoutError) await terminateOcrWorker();
    throw error;
  }
}

async function recognizeInner(blob: Blob, onProgress: ((update: OcrProgress) => void) | undefined, deadline: number) {
  const worker = await getOcrWorker(onProgress);
  const { prepareCardForOcr, rotateBlob, cropLower } = await import("./ocrPreprocess");
  onProgress?.({ status: "preparing image", progress: 0 });
  const prepared = await prepareCardForOcr(blob, 1600);
  let best = { text: "", value: -1, junk: true };
  const first = await worker.recognize(prepared.blob);
  const firstText = first.data.text ?? "";
  best = { text: firstText, value: score(firstText, first.data.confidence ?? 0), junk: isJunk(firstText, first.data.confidence ?? 0) };
  // Sideways cards often produce garbage with a middling confidence: retry rotations unless the upright
  // reading is clearly good (confident AND contains contact details).
  const uprightGood = hasStructuredContact(firstText) && (first.data.confidence ?? 0) >= 70;
  // Rotation retries only when the upright reading is junk (sideways card), and only while time remains.
  if (!uprightGood) {
    for (const rotation of [90, 270, 180] as const) {
      if (deadline - Date.now() < 4000) break;
      const rotated = await rotateBlob(prepared.blob, rotation);
      const result = await worker.recognize(rotated);
      const text = result.data.text ?? "";
      const value = score(text, result.data.confidence ?? 0);
      if (value > best.value) best = { text, value, junk: isJunk(text, result.data.confidence ?? 0) };
      if (hasStructuredContact(text) && (result.data.confidence ?? 0) >= 70) break;
    }
  }
  let text = best.text;
  if (!ADDRESS_LINE_RE.test(text) && deadline - Date.now() > 6000) {
    try {
      const lower = await cropLower(prepared.blob, 0.66);
      const result = await worker.recognize(lower);
      const extra = (result.data.text ?? "")
        .split("\n")
        .map((line) => line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s*[|¦]\s*$/, "").trim())
        .map((line) => {
          // An Arabic address line sometimes gets stray Latin fragments (e.g. "Spl ERY") from the mixed model: drop them.
          const arabic = (line.match(/[\u0600-\u06FF]/g) ?? []).length;
          const latin = (line.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;
          if (arabic >= 6 && latin > 0 && latin < arabic) return line.replace(/[A-Za-zÀ-ÿĞğİıŞş]+/g, " ").replace(/\s{2,}/g, " ").replace(/\s+([,،.])/g, "$1").trim();
          return line;
        })
        .filter((line) => ADDRESS_LINE_RE.test(line) && line.length >= 6 && line.length <= 160);
      if (extra.length) text = `${text.replace(/\s+$/, "")}\n${extra.join("\n")}\n`;
    } catch (error) {
      console.warn("[ocr] lower-part pass failed", error);
    }
  }
  return text;
}

const ADDRESS_LINE_RE = /(street|st\.|road|rd\.|avenue|ave\.|district|floor|building|bldg|p\.?o\.? box|zone|industrial|mah\.|mahalle|cad\.|cadde|sok\.|sokak|no[:.]?\s*\d|شارع|حي |مبنى|الدور|منطقة|عمارة|طريق|ميدان)/i;
