export async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) {
    binary += String.fromCharCode(...bytes.subarray(i, i + size));
  }
  const mime = blob.type || "image/jpeg";
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function compressImage(blob: Blob, maxEdge = 1600, quality = 0.86): Promise<Blob> {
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
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  return out ?? blob;
}

export async function squareCrop(blob: Blob, size = 640): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return blob;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  return out ?? blob;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function slugFile(value: string) {
  const clean = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return clean.slice(0, 42) || "client";
}

/**
 * Stored card photos: JPEG, max 1200px long edge, quality 0.7 (small enough for iOS IndexedDB / localStorage).
 * Returns a data: URL string (iOS cannot store Blobs in IndexedDB), or null when there is no image.
 * Falls back to the original data URL if re-encoding fails.
 */
export async function compressForStorage(value: import("./binary").StoredBinary, maxEdge = 1200, quality = 0.7): Promise<string | null> {
  const { toBlob, toDataUrl } = await import("./binary");
  if (value == null) return null;
  const original = await toDataUrl(value).catch(() => null);
  const blob = toBlob(value);
  if (!blob) return original;
  try {
    const out = await compressImage(blob, maxEdge, quality);
    const url = await toDataUrl(out);
    if (url && (!original || url.length <= original.length)) return url;
    return original ?? url;
  } catch {
    return original;
  }
}
