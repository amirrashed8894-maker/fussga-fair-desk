/**
 * Find the business card inside a phone photo (e.g. a small card on a cluttered table).
 * Cards are light, low-saturation rectangles, so: downscale, threshold "paper-like" pixels,
 * label connected regions, and pick the largest region that is rectangular enough.
 * Returns a crop rectangle in the source image's pixel coordinates, or null when unsure.
 */
export type CropRect = { x: number; y: number; width: number; height: number };

export function detectCardRect(source: CanvasImageSource, sourceWidth: number, sourceHeight: number): CropRect | null {
  const target = 480;
  const scale = Math.min(1, target / Math.max(sourceWidth, sourceHeight));
  const w = Math.max(1, Math.round(sourceWidth * scale));
  const h = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = (mx - mn) / (mx + 1);
    mask[p] = lum > 165 && sat < 0.28 ? 1 : 0;
  }
  // Opening (erode then dilate, 3x3) removes thin light clutter like wires or highlights.
  const erode = morph(mask, w, h, false);
  const opened = morph(erode, w, h, true);

  const labels = new Int32Array(n).fill(-1);
  const stack: number[] = [];
  type Comp = { area: number; minX: number; minY: number; maxX: number; maxY: number };
  const comps: Comp[] = [];
  for (let start = 0; start < n; start++) {
    if (!opened[start] || labels[start] !== -1) continue;
    const id = comps.length;
    const comp: Comp = { area: 0, minX: w, minY: h, maxX: 0, maxY: 0 };
    labels[start] = id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w, y = (p - x) / w;
      comp.area++;
      if (x < comp.minX) comp.minX = x;
      if (x > comp.maxX) comp.maxX = x;
      if (y < comp.minY) comp.minY = y;
      if (y > comp.maxY) comp.maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (opened[q] && labels[q] === -1) { labels[q] = id; stack.push(q); }
      }
    }
    comps.push(comp);
  }

  let best: { rect: CropRect; score: number } | null = null;
  for (const c of comps) {
    const bw = c.maxX - c.minX + 1, bh = c.maxY - c.minY + 1;
    const bboxFrac = (bw * bh) / n;
    const fill = c.area / (bw * bh);
    const aspect = Math.max(bw, bh) / Math.min(bw, bh);
    // Card must be a meaningful part of the photo, fill its box (rectangle), and be card-shaped.
    if (bboxFrac < 0.03 || bboxFrac > 0.92) continue;
    if (fill < 0.6) continue;
    if (aspect < 1.15 || aspect > 2.6) continue;
    const score = c.area * fill;
    if (!best || score > best.score) {
      const padX = bw * 0.04, padY = bh * 0.04;
      const x0 = Math.max(0, c.minX - padX), y0 = Math.max(0, c.minY - padY);
      const x1 = Math.min(w, c.maxX + 1 + padX), y1 = Math.min(h, c.maxY + 1 + padY);
      best = {
        score,
        rect: {
          x: Math.round((x0 / w) * sourceWidth),
          y: Math.round((y0 / h) * sourceHeight),
          width: Math.round(((x1 - x0) / w) * sourceWidth),
          height: Math.round(((y1 - y0) / h) * sourceHeight),
        },
      };
    }
  }
  return best?.rect ?? null;
}

function morph(src: Uint8Array, w: number, h: number, dilate: boolean): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = dilate ? 0 : 1;
    for (let dy = -1; dy <= 1 && (dilate ? !v : v); dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      const inside = nx >= 0 && ny >= 0 && nx < w && ny < h;
      const s = inside ? src[ny * w + nx] : 0;
      if (dilate) { if (s) { v = 1; break; } }
      else if (!s) { v = 0; break; }
    }
    out[y * w + x] = v;
  }
  return out;
}
