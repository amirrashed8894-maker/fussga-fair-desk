/**
 * Image preprocessing for business-card OCR (canvas only, works on iOS Safari):
 * - respects EXIF orientation (createImageBitmap imageOrientation: "from-image")
 * - upscales small photos so text is ~ large enough for Tesseract
 * - grayscale + contrast stretch
 * - rotation variants (0°, 90°, 270°, 180°) for cards photographed sideways
 */

export type Rotation = 0 | 90 | 180 | 270;

export async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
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

/**
 * Crop the lower part of an image (used for a second OCR pass: Tesseract sometimes drops the
 * bottom address line of a card when the whole card is analysed at once).
 */
export async function cropLower(blob: Blob, fromRatio = 0.45): Promise<Blob> {
  const bitmap = await loadBitmap(blob);
  const top = Math.round(bitmap.height * fromRatio);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = Math.max(1, bitmap.height - top);
  const ctx = canvas.getContext("2d");
  if (!ctx) return blob;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, top, bitmap.width, bitmap.height - top, 0, 0, bitmap.width, bitmap.height - top);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return out ?? blob;
}

/**
 * Build 20j: cards often print the company name in white on a dark band at the top, which Tesseract reads as
 * garbage. Crop the top band; when it is dark, return it inverted (dark text on light), else null.
 */
export async function cropDarkTopInverted(blob: Blob, maxRatio = 0.4): Promise<Blob | null> {
  const bitmap = await loadBitmap(blob);
  const limit = Math.max(1, Math.round(bitmap.height * maxRatio));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = limit;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) { bitmap.close(); return null; }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, bitmap.width, limit, 0, 0, bitmap.width, limit);
  const fullHeight = bitmap.height;
  bitmap.close();
  const image = ctx.getImageData(0, 0, canvas.width, limit);
  const d = image.data;
  const w = canvas.width;
  // Contiguous dark rows from the very top (the header band); its height ends where rows turn light again.
  let end = 0;
  for (let y = 0; y < limit; y++) {
    let sum = 0;
    for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 4; sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }
    const mean = sum / Math.ceil(w / 4);
    if (mean < 135) end = y + 1; else if (y - end > 6) break;
  }
  if (end < fullHeight * 0.05) return null;
  const band = document.createElement("canvas");
  band.width = w;
  band.height = end;
  const bctx = band.getContext("2d");
  if (!bctx) return null;
  const crop = ctx.getImageData(0, 0, w, end);
  for (let i = 0; i < crop.data.length; i += 4) { crop.data[i] = 255 - crop.data[i]; crop.data[i + 1] = 255 - crop.data[i + 1]; crop.data[i + 2] = 255 - crop.data[i + 2]; }
  bctx.putImageData(crop, 0, 0);
  return await new Promise<Blob | null>((resolve) => band.toBlob(resolve, "image/png"));
}

export type PreparedCard = { blob: Blob; cropped: boolean; width: number; height: number; /** Same crop in colour (Build 20j): white-on-dark headers stay readable for the server OCR. */ colorBlob?: Blob };

/**
 * Prepare a phone photo for OCR:
 * - EXIF orientation applied, downscaled so the long edge is <= maxLongEdge (default 1600: keeps
 *   iPhone memory low on 12MP photos)
 * - auto-crops the card when a light, card-shaped rectangle is found in a larger scene
 * - the crop is scaled so its long edge is ~1400px (small cards become readable)
 * - grayscale + contrast stretch
 */
export async function prepareCardForOcr(blob: Blob, maxLongEdge = 1600): Promise<PreparedCard> {
  const { detectCardRect } = await import("./cardDetect");
  const bitmap = await loadBitmap(blob);
  const longEdge = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(1, maxLongEdge / longEdge);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const base = document.createElement("canvas");
  base.width = w;
  base.height = h;
  const bctx = base.getContext("2d");
  if (!bctx) return { blob, cropped: false, width: bitmap.width, height: bitmap.height };
  bctx.fillStyle = "#fff";
  bctx.fillRect(0, 0, w, h);
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = "high";
  bctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  let rect: CropRectLike | null = null;
  try {
    rect = detectCardRect(base, w, h);
  } catch {
    rect = null;
  }
  // Build 20j: the detector only finds the light "paper" part, so a coloured header/footer band printed at the
  // card edge (often holding the company name) was cut off. When the rectangle is close to an image edge, snap to it.
  if (rect) {
    let x0 = rect.x, y0 = rect.y, x1 = rect.x + rect.width, y1 = rect.y + rect.height;
    if (y0 <= rect.height * 0.25) y0 = 0;
    if (x0 <= rect.width * 0.2) x0 = 0;
    if (h - y1 <= rect.height * 0.25) y1 = h;
    if (w - x1 <= rect.width * 0.2) x1 = w;
    rect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }
  const sx = rect ? rect.x : 0, sy = rect ? rect.y : 0;
  const sw = rect ? rect.width : w, sh = rect ? rect.height : h;
  const cropLong = Math.max(sw, sh);
  // Upscale small crops (up to 2.5x) toward 1400px; never exceed maxLongEdge.
  const outScale = Math.min(2.5, Math.max(1, 1400 / cropLong), maxLongEdge / cropLong);
  const ow = Math.max(1, Math.round(sw * outScale));
  const oh = Math.max(1, Math.round(sh * outScale));
  const out = document.createElement("canvas");
  out.width = ow;
  out.height = oh;
  const octx = out.getContext("2d", { willReadFrequently: true });
  if (!octx) return { blob, cropped: false, width: w, height: h };
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, ow, oh);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(base, sx, sy, sw, sh, 0, 0, ow, oh);
  let colorBlob: Blob | undefined;
  try { colorBlob = (await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.88))) ?? undefined; } catch { colorBlob = undefined; }
  enhance(octx, ow, oh);
  const outBlob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  return { blob: outBlob ?? blob, cropped: Boolean(rect), width: ow, height: oh, colorBlob };
}

type CropRectLike = { x: number; y: number; width: number; height: number };

/** Rotate an already prepared image by 90/180/270 degrees. */
export async function rotateBlob(blob: Blob, rotation: Rotation): Promise<Blob> {
  if (rotation === 0) return blob;
  const bitmap = await loadBitmap(blob);
  const swap = rotation === 90 || rotation === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? bitmap.height : bitmap.width;
  canvas.height = swap ? bitmap.width : bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return blob;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return out ?? blob;
}
