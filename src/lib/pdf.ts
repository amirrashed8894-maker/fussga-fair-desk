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

async function renderWithHtml2Canvas(clone: HTMLElement) {
  const { default: html2canvas } = await import("html2canvas");
  return html2canvas(clone, {
    scale: 2,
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

export async function sheetsToPdf(sheets: HTMLElement[]) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  for (let index = 0; index < sheets.length; index += 1) {
    const { holder, clone } = cloneForCapture(sheets[index]);
    let canvas: HTMLCanvasElement;
    try {
      await waitForImages(clone);
      try {
        canvas = await renderWithHtml2Canvas(clone);
      } catch (error) {
        console.warn("[pdf] html2canvas failed, falling back to html-to-image", error);
        canvas = await renderWithHtmlToImage(clone);
      }
    } finally {
      holder.remove();
    }
    const image = canvas.toDataURL("image/jpeg", 0.92);
    if (index > 0) pdf.addPage();
    pdf.addImage(image, "JPEG", 0, 0, 210, 297);
  }
  return pdf.output("blob");
}
