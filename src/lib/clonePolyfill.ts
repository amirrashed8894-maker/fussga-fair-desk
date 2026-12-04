/**
 * Build 19: structuredClone polyfill.
 *
 * The in-memory IndexedDB used in Lockdown Mode (fake-indexeddb) calls structuredClone() for every
 * insert and read. If structuredClone is missing, every DB operation throws
 * "TypeError: structuredClone is not a function": the localStorage snapshot cannot be restored and
 * saves fall back to the pending queue. This polyfill must be the FIRST import of main.tsx so it is
 * installed before any module uses the fallback DB.
 */
type CloneFn = <T>(value: T) => T;

function clone<T>(value: T, seen = new Map<object, unknown>()): T {
  if (value === null || typeof value !== "object") {
    if (typeof value === "function" || typeof value === "symbol") throw new DOMException("The object can not be cloned.", "DataCloneError");
    return value;
  }
  const obj = value as unknown as object;
  if (seen.has(obj)) return seen.get(obj) as T;
  if (obj instanceof Date) return new Date(obj.getTime()) as unknown as T;
  if (obj instanceof RegExp) return new RegExp(obj.source, obj.flags) as unknown as T;
  if (typeof Blob !== "undefined" && obj instanceof Blob) return obj.slice(0, obj.size, obj.type) as unknown as T;
  if (obj instanceof ArrayBuffer) return obj.slice(0) as unknown as T;
  if (ArrayBuffer.isView(obj)) {
    if (obj instanceof DataView) return new DataView(obj.buffer.slice(obj.byteOffset, obj.byteOffset + obj.byteLength)) as unknown as T;
    const Ctor = (obj as unknown as { constructor: new (b: ArrayBuffer) => unknown }).constructor;
    const buf = obj.buffer.slice(obj.byteOffset, obj.byteOffset + obj.byteLength) as ArrayBuffer;
    return new Ctor(buf) as T;
  }
  if (obj instanceof Map) {
    const out = new Map();
    seen.set(obj, out);
    obj.forEach((v, k) => out.set(clone(k, seen), clone(v, seen)));
    return out as unknown as T;
  }
  if (obj instanceof Set) {
    const out = new Set();
    seen.set(obj, out);
    obj.forEach((v) => out.add(clone(v, seen)));
    return out as unknown as T;
  }
  if (Array.isArray(obj)) {
    const out: unknown[] = [];
    seen.set(obj, out);
    for (const item of obj) out.push(clone(item, seen));
    return out as unknown as T;
  }
  const out: Record<string, unknown> = {};
  seen.set(obj, out);
  for (const key of Object.keys(obj)) out[key] = clone((obj as Record<string, unknown>)[key], seen);
  return out as T;
}

export function installStructuredClonePolyfill() {
  const g = globalThis as unknown as { structuredClone?: CloneFn };
  if (typeof g.structuredClone === "function") return;
  const poly: CloneFn = (value) => clone(value);
  try {
    g.structuredClone = poly;
  } catch { /* ignore */ }
  if (typeof g.structuredClone !== "function") {
    try { Object.defineProperty(globalThis, "structuredClone", { value: poly, writable: true, configurable: true }); } catch { /* ignore */ }
  }
}

installStructuredClonePolyfill();
