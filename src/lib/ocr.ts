import { createWorker, type Worker } from "tesseract.js";

export type OcrProgress = { status: string; progress: number };

let workerPromise: Promise<Worker> | null = null;

function asset(path: string) {
  return new URL(path, window.location.origin + import.meta.env.BASE_URL).href;
}

export function getOcrWorker(onProgress?: (update: OcrProgress) => void) {
  if (!workerPromise) {
    workerPromise = createWorker("eng+ara+tur", 1, {
      workerPath: asset("tesseract/worker.min.js"),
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

/**
 * OCR a business card. The photo is preprocessed (EXIF orientation, upscale, grayscale,
 * contrast). If the result looks weak, the card is retried rotated 90°/270°/180° and the
 * best reading wins (cards are often photographed sideways on a phone).
 */
export async function recognizeCard(blob: Blob, onProgress?: (update: OcrProgress) => void) {
  const worker = await getOcrWorker(onProgress);
  const { preprocessCard } = await import("./ocrPreprocess");
  let best = { text: "", value: -1 };
  const rotations = [0, 90, 270, 180] as const;
  for (const rotation of rotations) {
    let input: Blob = blob;
    try {
      input = await preprocessCard(blob, rotation);
    } catch (error) {
      console.warn("[ocr] preprocess failed", error);
      if (rotation !== 0) continue;
    }
    const result = await worker.recognize(input);
    const text = result.data.text ?? "";
    const value = score(text, result.data.confidence ?? 0);
    if (value > best.value) best = { text, value };
    // Good enough: stop early (most cards are upright). Also stop if the upright reading
    // already contains contact details, so phones don't wait for 3 more rotated passes.
    const hasContacts = hasContactDetails(text);
    if (((result.data.confidence ?? 0) >= 70 && value >= 85) || (rotation === 0 && hasContacts && (result.data.confidence ?? 0) >= 55)) break;
  }
  return best.text;
}
