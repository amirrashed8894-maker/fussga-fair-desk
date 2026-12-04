/**
 * Image preprocessing for business-card OCR (canvas only, works on iOS Safari):
 * - respects EXIF orientation (createImageBitmap imageOrientation: "from-image")
 * - upscales small photos so text is ~ large enough for Tesseract
 * - grayscale + contrast stretch
 * - rotation variants (0°, 90°, 270°, 180°) for cards photographed sideways
 */

export type Rotation = 0 | 90 | 180 | 270;

async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(blob);
  }
}

function enhance(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const gray = new Uint8ClampedArray(width * height);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    gray[p] = g;
    hist[g]++;
  }
  // Contrast stretch between the 2nd and 98th percentiles.
  const total = width * height;
  let low = 0;
  let high = 255;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * 0.02) { low = v; break; }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v];
    if (acc >= total * 0.02) { high = v; break; }
  }
  const range = Math.max(1, high - low);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const v = Math.max(0, Math.min(255, ((gray[p] - low) * 255) / range));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
}

/** Returns a preprocessed PNG blob rotated by `rotation` degrees clockwise. */
export async function preprocessCard(blob: Blob, rotation: Rotation = 0, targetLongEdge = 2000): Promise<Blob> {
  const bitmap = await loadBitmap(blob);
  const longEdge = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(3, Math.max(1, targetLongEdge / longEdge), 4000 / longEdge);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const swap = rotation === 90 || rotation === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return blob;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  enhance(ctx, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return out ?? blob;
}
