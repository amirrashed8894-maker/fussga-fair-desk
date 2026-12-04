import { toCanvas } from "html-to-image";
import { jsPDF } from "jspdf";

let fontCssPromise: Promise<string> | null = null;

async function fontDataUrl(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Font missing: ${path}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) binary += String.fromCharCode(...bytes.subarray(i, i + size));
  return `data:font/ttf;base64,${btoa(binary)}`;
}

export function embeddedFontCss() {
  if (!fontCssPromise) {
    const base = import.meta.env.BASE_URL;
    fontCssPromise = (async () => {
      const [regular, semi, bold, latin, serif] = await Promise.all([
        fontDataUrl(`${base}fonts/IBMPlexSansArabic-Regular.ttf`),
        fontDataUrl(`${base}fonts/IBMPlexSansArabic-SemiBold.ttf`),
        fontDataUrl(`${base}fonts/IBMPlexSansArabic-Bold.ttf`),
        fontDataUrl(`${base}fonts/IBMPlexSans-wght.ttf`),
        fontDataUrl(`${base}fonts/CormorantGaramond-wght.ttf`),
      ]);
      return `
        @font-face { font-family: "IBM Plex Sans Arabic"; src: url("${regular}") format("truetype"); font-weight: 400; font-style: normal; }
        @font-face { font-family: "IBM Plex Sans Arabic"; src: url("${semi}") format("truetype"); font-weight: 600; font-style: normal; }
        @font-face { font-family: "IBM Plex Sans Arabic"; src: url("${bold}") format("truetype"); font-weight: 700; font-style: normal; }
        @font-face { font-family: "IBM Plex Sans"; src: url("${latin}") format("truetype"); font-weight: 100 700; font-style: normal; }
        @font-face { font-family: "Cormorant Garamond"; src: url("${serif}") format("truetype"); font-weight: 400 700; font-style: normal; }
      `;
    })().catch((error) => {
      fontCssPromise = null;
      throw error;
    });
  }
  return fontCssPromise;
}

export async function sheetsToPdf(sheets: HTMLElement[]) {
  const fontEmbedCSS = await embeddedFontCss();
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  for (let index = 0; index < sheets.length; index += 1) {
    const canvas = await toCanvas(sheets[index], {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      fontEmbedCSS,
      cacheBust: true,
    });
    const image = canvas.toDataURL("image/jpeg", 0.92);
    if (index > 0) pdf.addPage();
    pdf.addImage(image, "JPEG", 0, 0, 210, 297);
  }
  return pdf.output("blob");
}
