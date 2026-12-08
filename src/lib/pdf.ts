import { jsPDF } from "jspdf";

/**
 * Rasterise report sheets to PDF.
 *
 * On iPhone Safari / WebKit, html-to-image (SVG foreignObject) drops <img> and CSS
 * background images from the sheet (team portraits and business-card photos came out as
 * blank boxes), and it also drops images that sit outside the viewport in the scaled
 * preview. html2canvas draws the DOM itself and renders those photos correctly, so it is
 * the primary renderer. html-to-image is kept only as a fallback.
 */
function cloneForCapture(sheet: HTMLElement) {
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "position:fixed;left:0;top:0;z-index:-1;pointer-events:none;background:#ffffff;";
  const clone = sheet.cloneNode(true) as HTMLElement;
  clone.style.transform = "none";
  clone.style.margin = "0";
  holder.appendChild(clone);
  document.body.appendChild(holder);
  return { holder, clone };
}

async function waitForImages(root: HTMLElement) {
  const images = [...root.querySelectorAll("img")];
  await Promise.all(images.map((img) => (img.decode ? img.decode().catch(() => undefined) : Promise.resolve())));
  if (document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
}

async function renderWithHtml2Canvas(clone: HTMLElement, scale = 3) {
  const { default: html2canvas } = await import("html2canvas");
  // html2canvas draws text a few px low inside small filled pills; the report CSS compensates
  // for this flag only while the clone is being rasterised.
  clone.setAttribute("data-h2c", "1");
  return html2canvas(clone, {
    scale,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
    width: clone.offsetWidth,
    height: clone.offsetHeight,
    windowWidth: Math.max(clone.offsetWidth, window.innerWidth),
    windowHeight: Math.max(clone.offsetHeight, window.innerHeight),
  });
}

async function renderWithHtmlToImage(clone: HTMLElement) {
  const { toCanvas } = await import("html-to-image");
  for (let warm = 0; warm < 2; warm += 1) {
    try {
      await toCanvas(clone, { pixelRatio: 1, backgroundColor: "#ffffff", cacheBust: false });
    } catch {
      /* warm-up only */
    }
  }
  return toCanvas(clone, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: false });
}

export type SheetsToPdfOptions = { scale?: number; quality?: number; onProgress?: (done: number, total: number) => void };

export async function sheetsToPdf(sheets: HTMLElement[], options: SheetsToPdfOptions = {}) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  for (let index = 0; index < sheets.length; index += 1) {
    const { holder, clone } = cloneForCapture(sheets[index]);
    let canvas: HTMLCanvasElement;
    try {
      await waitForImages(clone);
      try {
        canvas = await renderWithHtml2Canvas(clone, options.scale ?? 3);
      } catch (error) {
        console.warn("[pdf] html2canvas failed, falling back to html-to-image", error);
        canvas = await renderWithHtmlToImage(clone);
      }
      const image = canvas.toDataURL("image/jpeg", options.quality ?? 0.9);
      if (index > 0) pdf.addPage();
      pdf.addImage(image, "JPEG", 0, 0, 210, 297);
      // Overlay the photos as separate high-resolution images (the page itself is a raster).
      // Must run while the clone is still in the document so the photo boxes can be measured.
      await overlayHighResPhotos(pdf, clone);
      addLinkAnnotations(pdf, clone);
      options.onProgress?.(index + 1, sheets.length);
    } finally {
      holder.remove();
    }
  }
  return pdf.output("blob");
}

const PAGE_W_MM = 210;
const PAGE_H_MM = 297;

/** Load an image source and return a JPEG data URL plus its pixel size. */
async function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rectIn(el: Element, sheet: HTMLElement) {
  const r = el.getBoundingClientRect();
  const s = sheet.getBoundingClientRect();
  const kx = PAGE_W_MM / (s.width || 1);
  const ky = PAGE_H_MM / (s.height || 1);
  return { x: (r.left - s.left) * kx, y: (r.top - s.top) * ky, w: r.width * kx, h: r.height * ky };
}

/** Build 20k: real, tappable PDF links over the rasterised page: every <a data-pdf-link href> becomes a link annotation. */
function addLinkAnnotations(pdf: jsPDF, sheet: HTMLElement) {
  for (const el of sheet.querySelectorAll<HTMLAnchorElement>("a[data-pdf-link][href]")) {
    try {
      const box = rectIn(el, sheet);
      if (box.w <= 0 || box.h <= 0) continue;
      pdf.link(box.x, box.y, box.w, box.h, { url: el.href });
    } catch { /* a missing annotation must never break the PDF */ }
  }
}

async function overlayHighResPhotos(pdf: jsPDF, sheet: HTMLElement) {
  const targets = [...sheet.querySelectorAll<HTMLElement>("[data-pdf-hq]")];
  for (const el of targets) {
    try {
      const kind = el.getAttribute("data-pdf-hq");
      const src = el.getAttribute("data-pdf-src") || (el instanceof HTMLImageElement ? el.currentSrc || el.src : "");
      if (!src) continue;
      const img = await loadImage(src);
      if (!img || !img.naturalWidth) continue;
      const box = rectIn(el, sheet);
      if (box.w <= 0 || box.h <= 0) continue;
      if (kind === "portrait") {
        // Circular crop on a canvas, 3x the drawn size at ~300 dpi (1 mm = 11.8 px).
        const px = Math.max(240, Math.round(box.w * 11.8 * 3));
        const c = document.createElement("canvas");
        c.width = px;
        c.height = px;
        const ctx = c.getContext("2d");
        if (!ctx) continue;
        ctx.beginPath();
        ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
        ctx.clip();
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, px, px);
        pdf.addImage(c.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h);
        continue;
      }
      // Card: object-fit contain inside the box.
      const scale = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      const x = box.x + (box.w - w) / 2;
      const y = box.y + (box.h - h) / 2;
      const format = /^data:image\/png/i.test(src) ? "PNG" : "JPEG";
      pdf.addImage(src, format, x, y, w, h, undefined, "NONE");
    } catch (error) {
      console.warn("[pdf] high-res photo overlay failed", error);
    }
  }
}
