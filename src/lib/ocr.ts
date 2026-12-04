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

export async function recognizeCard(blob: Blob, onProgress?: (update: OcrProgress) => void) {
  const worker = await getOcrWorker(onProgress);
  const result = await worker.recognize(blob);
  return result.data.text ?? "";
}
