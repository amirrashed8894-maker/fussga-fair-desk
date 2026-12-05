import { ocrLog } from "./ocrDebug";

/**
 * Server-side OCR fallback: OCR.space free API (public demo key "helloworld"), which sends
 * `access-control-allow-origin: *`, so the browser can call it directly without our own server.
 * Used only when the in-browser Tesseract worker fails or stalls. The image is downscaled to
 * <= 1200px JPEG on the client before upload.
 */
export const REMOTE_OCR_ENDPOINT = "https://api.ocr.space/parse/image";
const DEMO_KEY = "helloworld";

async function toJpeg(blob: Blob, maxEdge = 1200, quality = 0.82): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(blob);
  }
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return blob;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  return out ?? blob;
}

type OcrSpaceResponse = {
  ParsedResults?: { ParsedText?: string; FileParseExitCode?: number }[];
  OCRExitCode?: number;
  IsErroredOnProcessing?: boolean;
  ErrorMessage?: string[] | string;
};

class RemoteOcrError extends Error {
  constructor(message: string, readonly status?: number, readonly retryable = false) {
    super(message);
  }
}

async function remoteOcrOnce(upload: Blob, timeoutMs: number): Promise<string> {
  const form = new FormData();
  form.append("apikey", DEMO_KEY);
  form.append("file", upload, "card.jpg");
  form.append("language", "eng"); // the English engine of OCR.space also reads Arabic script
  form.append("OCREngine", "2");
  form.append("scale", "true");
  form.append("detectOrientation", "true");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(REMOTE_OCR_ENDPOINT, { method: "POST", body: form, signal: controller.signal });
    if (!res.ok) throw new RemoteOcrError(`HTTP ${res.status}`, res.status, res.status === 429 || res.status >= 500);
    const data = (await res.json()) as OcrSpaceResponse;
    // Build 20j: the demo key prepends "[Note: the 'helloworld' demo key is for testing only ... https://ocr.space/...]" to the text.
    const text = (data.ParsedResults ?? []).map((r) => r.ParsedText ?? "").join("\n")
      .replace(/^\s*\[Note:[^\]]*\]\s*/gim, "")
      .trim();
    ocrLog(`server OCR: HTTP ${res.status}, exit ${data.OCRExitCode}, ${text.length} chars, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    if (!text) {
      const err = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join("; ") : data.ErrorMessage;
      // OCR.space reports rate limits / processing errors inside a 200 response sometimes.
      const rateLimited = /limit|too many|quota|busy/i.test(err ?? "");
      throw new RemoteOcrError(err || "empty result", res.status, rateLimited);
    }
    return text;
  } catch (error) {
    if (error instanceof RemoteOcrError) throw error;
    const aborted = error instanceof Error && error.name === "AbortError";
    // Network failures (fetch TypeError) are retried; aborts (our timeout) are not.
    throw new RemoteOcrError(aborted ? "timeout" : error instanceof Error ? error.message : String(error), undefined, !aborted);
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Server OCR with retries on HTTP 429 / 5xx / network errors (backoff 1.5s, 3.5s). */
export async function remoteOcr(image: Blob, timeoutMs = 25000): Promise<string> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
  const upload = await toJpeg(image, 1200).catch(() => image);
  const delays = [1500, 3500];
  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    ocrLog(`server OCR: uploading ${Math.round(upload.size / 1024)} KB${attempt ? ` (retry ${attempt})` : ""}`);
    try {
      return await remoteOcrOnce(upload, timeoutMs);
    } catch (error) {
      lastError = error;
      const retryable = error instanceof RemoteOcrError && error.retryable;
      ocrLog(`server OCR failed: ${error instanceof Error ? error.message : String(error)}${retryable && attempt < delays.length ? `, retrying in ${delays[attempt] / 1000}s` : ""}`);
      if (!retryable || attempt === delays.length) break;
      await sleep(delays[attempt]);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
