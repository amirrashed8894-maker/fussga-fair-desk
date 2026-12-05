import { createWorker, type Worker } from "tesseract.js";
import { ocrLog } from "./ocrDebug";

export type OcrProgress = { status: string; progress: number };

export type OcrLang = "eng" | "ara";
const workers = new Map<OcrLang, Promise<Worker>>();

function asset(path: string) {
  return new URL(path, window.location.origin + import.meta.env.BASE_URL).href;
}

let workerCreationFailed = false;
export function markWorkerCreationFailed(reason: string) {
  if (!workerCreationFailed) ocrLog(`local engine: Worker creation failed (${reason}); using server OCR`);
  workerCreationFailed = true;
}
export class OcrServerBusyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OcrServerBusyError";
  }
}

export function workersSupported() {
  try {
    return !workerCreationFailed && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
  } catch {
    return false;
  }
}

export function getOcrWorker(onProgress?: (update: OcrProgress) => void, lang: OcrLang = "eng") {
  let promise = workers.get(lang);
  if (!promise) {
    if (!workersSupported()) {
      ocrLog(`local engine: Worker/WebAssembly unavailable`);
      return Promise.reject(new Error("Web Workers unavailable"));
    }
    ocrLog(`local engine: creating worker (${lang})`);
    promise = createWorker(lang, 1, {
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
      errorHandler: (error: unknown) => {
        ocrLog(`local engine error: ${error instanceof Error ? error.message : String(error)}`);
      },
    }).then((worker) => {
      ocrLog(`local engine: ready (${lang})`);
      return worker;
    }).catch((error) => {
      workers.delete(lang);
      ocrLog(`local engine: failed to start (${lang}): ${error instanceof Error ? error.message : String(error)}`);
      markWorkerCreationFailed(error instanceof Error ? error.message : String(error));
      throw error;
    });
    workers.set(lang, promise);
  }
  return promise;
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
  const pending = [...workers.values()];
  workers.clear();
  // Never block the UI on termination: a worker that never finished loading can't be awaited.
  for (const p of pending) {
    void p.then((w) => w.terminate()).catch(() => undefined);
  }
}

/** Start loading the OCR engine in the background (e.g. when the form opens) so capture is fast. */
export function warmUpOcr() {
  if (!workersSupported()) return;
  void getOcrWorker(undefined, "eng").catch(() => undefined);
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
export const LOCAL_STALL_MS = 8000;
export const OCR_TOTAL_TIMEOUT_MS = 45000;

/**
 * OCR a business card photo.
 * - Local engine: eng first (less memory), ara afterwards only if Arabic is detected and needed.
 * - Server fallback (OCR.space): starts automatically if the local engine has not started reading
 *   within 8s, or immediately if Web Workers are unavailable / the local engine fails.
 * - Overall cap 45s so Retry / manual buttons always appear.
 */
export async function recognizeCard(blob: Blob, onProgress?: (update: OcrProgress) => void, timeoutMs = OCR_TOTAL_TIMEOUT_MS) {
  const started = Date.now();
  ocrLog(`OCR start: image ${Math.round(blob.size / 1024)} KB ${blob.type || ""}`);
  onProgress?.({ status: "starting", progress: 0 });
  const { prepareCardForOcr } = await import("./ocrPreprocess");
  let preparedBlob = blob;
  let remoteBlob: Blob = blob;
  try {
    const prepared = await prepareCardForOcr(blob, 1200);
    preparedBlob = prepared.blob;
    // Build 20j: the server OCR gets the ORIGINAL colour image (the grayscale/cropped copy lost the white-on-dark company header).
    ocrLog(`prepared image: ${prepared.width}x${prepared.height}, card cropped: ${prepared.cropped ? "yes" : "no"}`);
  } catch (error) {
    ocrLog(`prepare failed, using original: ${error instanceof Error ? error.message : String(error)}`);
  }
  onProgress?.({ status: "preparing image", progress: 0 });

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let remoteStarted = false;
    let localFailed = false;
    let localReading = false;
    let localDone = false;
    const errors: string[] = [];

    const finish = (text: string, source: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(stallTimer);
      clearTimeout(totalTimer);
      ocrLog(`OCR done via ${source} in ${((Date.now() - started) / 1000).toFixed(1)}s (${text.trim().length} chars)`);
      resolve(text);
    };
    const fail = (source: string, error: unknown) => {
      errors.push(`${source}: ${error instanceof Error ? error.message : String(error)}`);
      ocrLog(`${source} failed: ${error instanceof Error ? error.message : String(error)}`);
      if (source === "local") {
        localFailed = true;
        void terminateOcrWorker();
        startRemote("local failed");
      } else if (localFailed) {
        if (!weakLocal && /HTTP (429|5\d\d)|limit|busy|Failed to fetch|Load failed|NetworkError/i.test(error instanceof Error ? error.message : String(error))) {
          if (settled) return;
          settled = true;
          clearTimeout(stallTimer);
          clearTimeout(totalTimer);
          reject(new OcrServerBusyError(error instanceof Error ? error.message : String(error)));
          return;
        }
        giveUp();
      } else if (localDone && weakLocal && weakLocal.trim()) {
        finish(weakLocal, "local (weak)");
      }
    };
    const giveUp = () => {
      if (settled) return;
      if (weakLocal && weakLocal.trim()) { settled = true; clearTimeout(stallTimer); clearTimeout(totalTimer); ocrLog("OCR: using weak local result"); resolve(weakLocal); return; }
      settled = true;
      clearTimeout(stallTimer);
      clearTimeout(totalTimer);
      reject(new OcrTimeoutError());
    };
    let remoteFailed = false;
    let weakLocal: string | null = null;
    const startRemote = (why: string) => {
      if (remoteStarted || settled) return;
      remoteStarted = true;
      ocrLog(`server OCR: starting (${why})`);
      onProgress?.({ status: "server ocr", progress: 0 });
      void import("./ocrRemote").then(({ remoteOcr }) => remoteOcr(remoteBlob)).then(
        (text) => finish(text, "server"),
        (error) => { remoteFailed = true; fail("server", error); },
      );
    };

    const stallTimer = setTimeout(() => {
      if (!localReading) startRemote(`local engine not reading after ${LOCAL_STALL_MS / 1000}s`);
    }, LOCAL_STALL_MS);
    const totalTimer = setTimeout(() => {
      ocrLog(`OCR: overall timeout ${timeoutMs / 1000}s. ${errors.join(" | ")}`);
      void terminateOcrWorker();
      giveUp();
    }, timeoutMs);

    if (!workersSupported()) {
      localFailed = true;
      startRemote("Web Workers unavailable");
      return;
    }
    const deadline = Date.now() + timeoutMs;
    void recognizeLocal(preparedBlob, (update) => {
      if (/recognizing/.test(update.status)) localReading = true;
      if (update.status && !/recognizing/.test(update.status)) ocrLog(`local engine: ${update.status} ${Math.round((update.progress || 0) * 100)}%`);
      onProgress?.(update);
    }, deadline).then(
      (text) => {
        // English-only local engine turns Arabic cards into Latin gibberish while keeping emails/phones,
        // so "has contact details" is not enough: require real Latin words or Arabic letters too.
        localDone = true;
        const latinWords = (text.match(/[A-Za-z]{4,}/g) ?? []).length;
        const weak = !text.trim() || !hasStructuredContact(text) || (latinWords < 3 && !ARABIC_RE_G.test(text));
        if (!weak) { finish(text, "local"); return; }
        // Weak local reading (e.g. an Arabic card read by the English model): cross-check on the server.
        ocrLog(`local engine: weak result (${text.trim().length} chars), cross-checking with server OCR`);
        weakLocal = text;
        if (remoteFailed) { finish(text, "local (weak)"); return; }
        startRemote("weak local result");
        if (remoteFailed) finish(text, "local (weak)");
      },
      (error) => fail("local", error),
    );
  });
}

async function recognizeLocal(preparedBlob: Blob, onProgress: ((update: OcrProgress) => void) | undefined, deadline: number) {
  const { rotateBlob, cropLower, cropDarkTopInverted } = await import("./ocrPreprocess");
  const worker = await getOcrWorker(onProgress, "eng");
  let best = { text: "", value: -1, junk: true };
  const first = await worker.recognize(preparedBlob);
  const firstText = first.data.text ?? "";
  best = { text: firstText, value: score(firstText, first.data.confidence ?? 0), junk: isJunk(firstText, first.data.confidence ?? 0) };
  const uprightGood = hasStructuredContact(firstText) && (first.data.confidence ?? 0) >= 70;
  if (!uprightGood) {
    for (const rotation of [90, 270, 180] as const) {
      if (deadline - Date.now() < 6000) break;
      const rotated = await rotateBlob(preparedBlob, rotation);
      const result = await worker.recognize(rotated);
      const text = result.data.text ?? "";
      const value = score(text, result.data.confidence ?? 0);
      if (value > best.value) best = { text, value, junk: isJunk(text, result.data.confidence ?? 0) };
      if (hasStructuredContact(text) && (result.data.confidence ?? 0) >= 70) break;
    }
  }
  let text = best.text;
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  // Arabic model only when Arabic script is present but the English pass was weak.
  if (arabicChars >= 8 && best.junk && deadline - Date.now() > 8000) {
    try {
      ocrLog("local engine: Arabic detected, second pass with ara");
      const ara = await getOcrWorker(onProgress, "ara");
      const result = await ara.recognize(preparedBlob);
      const araText = result.data.text ?? "";
      if (score(araText, result.data.confidence ?? 0) > best.value) text = araText;
    } catch (error) {
      ocrLog(`ara pass failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  // Build 20j: white-on-dark header band (company name): read it inverted and put clean lines first.
  if (deadline - Date.now() > 6000) {
    try {
      const band = await cropDarkTopInverted(preparedBlob, 0.4);
      if (band) {
        const result = await worker.recognize(band);
        const lines = (result.data.text ?? "")
          .split("\n")
          .map((line) => line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim())
          .filter((line) => {
            const letters = (line.match(/[A-Za-z\u00C0-\u024F\u0600-\u06FF]/g) ?? []).length;
            const compact = line.replace(/\s/g, "").length;
            return line.length >= 4 && compact > 0 && letters / compact >= 0.85 && /[A-Za-z\u00C0-\u024F\u0600-\u06FF]{3}/.test(line) && !/^(.)\1+$/.test(line.replace(/\s/g, ""));
          });
        if (lines.length) {
          ocrLog(`local engine: inverted header pass found ${lines.length} line(s)`);
          text = `${lines.join("\n")}\n${text.replace(/^\s+/, "")}`;
        }
      }
    } catch (error) {
      ocrLog(`header pass failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!ADDRESS_LINE_RE.test(text) && deadline - Date.now() > 6000) {
    try {
      const lower = await cropLower(preparedBlob, 0.66);
      const result = await worker.recognize(lower);
      const extra = (result.data.text ?? "")
        .split("\n")
        .map((line) => line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s*[|¦]\s*$/, "").trim())
        .map((line) => {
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

const ARABIC_RE_G = /[\u0600-\u06FF]/;
const ADDRESS_LINE_RE = /(street|st\.|road|rd\.|avenue|ave\.|district|floor|building|bldg|p\.?o\.? box|zone|industrial|mah\.|mahalle|cad\.|cadde|sok\.|sokak|no[:.]?\s*\d|شارع|حي |مبنى|الدور|منطقة|عمارة|طريق|ميدان)/i;
