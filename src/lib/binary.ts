/**
 * Binary storage that works on iOS Safari / WebKit.
 *
 * WebKit throws "UnknownError: Error preparing Blob/File data to be stored in object store"
 * when a Blob/File is written to IndexedDB. Strings and ArrayBuffers store fine, so every
 * image/PDF we persist is converted to a data: URL string first. Readers accept every
 * historical shape (Blob, ArrayBuffer, Uint8Array, data URL, backup {__blob} objects).
 */

export type StoredBinary =
  | string
  | Blob
  | ArrayBuffer
  | Uint8Array
  | { __blob: true; mime?: string; data: string }
  | null
  | undefined;

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) binary += String.fromCharCode(...bytes.subarray(i, i + size));
  return btoa(binary);
}

function base64ToBytes(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function isBackupBlob(value: unknown): value is { __blob: true; mime?: string; data: string } {
  return !!value && typeof value === "object" && (value as { __blob?: unknown }).__blob === true
    && typeof (value as { data?: unknown }).data === "string";
}

export function isBlobLike(value: unknown): value is Blob {
  return typeof Blob !== "undefined" && value instanceof Blob;
}

/** Convert anything we might have stored into a data: URL string (safe for IndexedDB on iOS). */
export async function toDataUrl(value: StoredBinary): Promise<string | null> {
  if (value == null) return null;
  if (typeof value === "string") return value.startsWith("data:") ? value : null;
  if (isBackupBlob(value)) return `data:${value.mime || "application/octet-stream"};base64,${value.data}`;
  try {
    let bytes: Uint8Array;
    let mime = "application/octet-stream";
    if (isBlobLike(value)) {
      bytes = new Uint8Array(await value.arrayBuffer());
      mime = value.type || mime;
    } else if (value instanceof ArrayBuffer) {
      bytes = new Uint8Array(value);
    } else if (ArrayBuffer.isView(value)) {
      bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    } else {
      return null;
    }
    if (bytes.byteLength === 0) return null;
    return `data:${mime};base64,${bytesToBase64(bytes)}`;
  } catch {
    return null;
  }
}

/** Convert stored data back into a Blob for downloads / object URLs (never written to IndexedDB). */
export function toBlob(value: StoredBinary): Blob | null {
  if (value == null) return null;
  if (isBlobLike(value)) return value;
  if (typeof value === "string") {
    const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(value);
    if (!match) return null;
    const mime = match[1] || "application/octet-stream";
    const bytes = match[2] ? base64ToBytes(match[3]) : new TextEncoder().encode(decodeURIComponent(match[3]));
    return new Blob([bytes.slice().buffer as ArrayBuffer], { type: mime });
  }
  if (isBackupBlob(value)) return new Blob([base64ToBytes(value.data).slice().buffer as ArrayBuffer], { type: value.mime || "application/octet-stream" });
  if (value instanceof ArrayBuffer) return new Blob([value]);
  if (ArrayBuffer.isView(value)) return new Blob([new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice().buffer as ArrayBuffer]);
  return null;
}

export function binarySize(value: StoredBinary): number {
  if (value == null) return 0;
  if (typeof value === "string") {
    const comma = value.indexOf(",");
    return comma >= 0 ? Math.floor(((value.length - comma - 1) * 3) / 4) : value.length;
  }
  if (isBlobLike(value)) return value.size;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (isBackupBlob(value)) return Math.floor((value.data.length * 3) / 4);
  return 0;
}

export function hasBinary(value: StoredBinary): boolean {
  return binarySize(value) > 0;
}

/** URL usable in <img src>. Data URLs are returned as-is; Blobs become object URLs (caller revokes blob: URLs). */
export function previewUrl(value: StoredBinary): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value.startsWith("data:") ? value : null;
  const blob = toBlob(value);
  return blob ? URL.createObjectURL(blob) : null;
}

export function revokePreviewUrl(url: string | null | undefined) {
  if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
}
