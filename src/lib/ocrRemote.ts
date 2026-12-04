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

export async function remoteOcr(image: Blob, timeoutMs = 25000): Promise<string> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
  const upload = await toJpeg(image, 1200).catch(() => image);
  ocrLog(`server OCR: uploading ${Math.round(upload.size / 1024)} KB`);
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
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as OcrSpaceResponse;
    const text = (data.ParsedResults ?? []).map((r) => r.ParsedText ?? "").join("\n").trim();
    ocrLog(`server OCR: HTTP ${res.status}, exit ${data.OCRExitCode}, ${text.length} chars, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    if (!text) {
      const err = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join("; ") : data.ErrorMessage;
      throw new Error(err || "empty result");
    }
    return text;
  } catch (error) {
    ocrLog(`server OCR failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
