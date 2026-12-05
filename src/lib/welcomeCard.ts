/**
 * FUSSGA WhatsApp welcome card ("modern invitation card"), drawn directly on a canvas.
 * No html2canvas / DOM rasterising: only canvas 2D calls, so it also works in iPhone Lockdown Mode.
 * Fonts degrade to system serif/sans when web fonts are blocked.
 */
import { DEFAULT_DEEP_CHECK_WHATSAPP } from "./deepCheck";
import { profileInfo, teamPhoto, type ProfileId } from "./profile";

export const WELCOME_W = 1080;
export const WELCOME_H = 1350;

const CRIMSON = "#7A1730";
const GOLD = "#C4A35A";
const GOLD_BRIGHT = "#E8C97A";
const GOLD_DEEP = "#A6843C";
const PAPER = "#FFFDF8";
const INK = "#3C1520";

const SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
const SANS = 'Inter, -apple-system, "Helvetica Neue", Arial, sans-serif';
const CAPS = 'Montserrat, Inter, -apple-system, "Helvetica Neue", Arial, sans-serif';

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F]/;

export type WelcomeInput = {
  /** Client contact name (may be empty). */
  name: string;
  /** Client company (will be abbreviated). */
  company: string;
  /** Team member whose page is open. */
  sender: ProfileId;
};

/* ---------------- text helpers ---------------- */

const LEGAL_SUFFIX = /^(co\.?|company|ltd\.?|limited|llc|l\.l\.c\.?|inc\.?|gmbh|corp\.?|corporation|sarl|s\.a\.e\.?|s\.a\.?|a\.ş\.?|aş|şti\.?|sti\.?|ltd\.şti\.?|plc|bv|nv|pvt\.?|pty|fze|fzco)$/i;
const GENERIC_WORD = /^(trading|trade|general|import|imports|export|exports|importing|exporting|international|intl\.?|global|enterprises?|industries|industrial|group|holding|holdings|foods?|food|agro|agri|agricultural|supplies|supply|suppliers|for|and|&|the|of|ve|ticaret|sanayi|gıda|dis|dış|للتجارة|والتجارة|شركة|مؤسسة|للاستيراد|والتصدير|للتصدير|والاستيراد)$/i;

function squash(s: string) {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

/** Short, human company name for the card, e.g. "ALDAWLYA FOR IMPORT & SUPPLIES" → "ALDAWLYA". */
export function shortCompanyName(company: string, max = 26): string {
  let name = squash(company);
  if (!name) return "";
  if (name.length <= max) return name;
  // Cut descriptive tails: "X for import & supplies", "X - Egypt", "X (Pty)", "X, trading".
  const cut = name.split(/\s+(?:for|for the|and|&|-|–|—|\||ve)\s+|[,(|]/i)[0]?.trim();
  if (cut && cut.length >= 2) name = cut;
  if (name.length <= max) return name;
  const words = name.split(" ");
  const suffix = words.length > 1 && LEGAL_SUFFIX.test(words[words.length - 1]) ? words[words.length - 1] : "";
  const core = (suffix ? words.slice(0, -1) : words).filter((w, i) => i === 0 || !GENERIC_WORD.test(w));
  let out = "";
  for (const w of core) {
    const next = out ? `${out} ${w}` : w;
    if (next.length + (suffix ? suffix.length + 1 : 0) > max) break;
    out = next;
  }
  if (!out) out = core[0] ?? name;
  if (suffix && `${out} ${suffix}`.length <= max) out = `${out} ${suffix}`;
  if (out.length > max) out = `${out.slice(0, Math.max(1, max - 1)).trim()}…`;
  return out;
}

/** Very long contact names keep first + last word on the card ("Muhammad … Al-Harbi"); the message text keeps the full name. */
export function shortContactName(name: string, max = 30): string {
  const n = squash(name);
  if (n.length <= max) return n;
  const words = n.split(" ");
  if (words.length > 2) {
    const short = `${words[0]} ${words[words.length - 1]}`;
    if (short.length <= max + 4) return short;
  }
  return n;
}

export function greetingFor(name: string): string {
  const n = shortContactName(name);
  if (!n) return "Dear Valued Partner";
  return `Dear ${n}`;
}

export function senderDisplayName(sender: ProfileId): string {
  return profileInfo[sender].nameEn;
}

export const WELCOME_BODY = [
  "It was a pleasure meeting you at Food Africa 2026 in Cairo.",
  "We would be delighted to open the door to a lasting partnership with **FUSSGA Agrofoods** — your source for premium fresh and frozen Egyptian and Turkish produce.",
  "Wishing you an excellent and prosperous season ahead.",
];

/** English message sent with the image (WhatsApp caption / wa.me text). */
export function welcomeMessageText(input: WelcomeInput): string {
  const who = squash(input.name);
  return [
    who ? `Dear ${who},` : "Dear Valued Partner,",
    "",
    "It was a pleasure meeting you at Food Africa 2026 in Cairo. We would be delighted to open the door to business with FUSSGA Agrofoods — premium fresh & frozen Egyptian and Turkish produce.",
    "",
    "Wishing you an excellent and prosperous season.",
    "",
    "Best regards,",
    senderDisplayName(input.sender),
    "FUSSGA Agrofoods",
  ].join("\n");
}

export function welcomeWaLink(e164: string, text: string) {
  return `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function welcomeFileName(input: WelcomeInput) {
  const slug = squash(input.company || input.name || "client").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "client";
  return `FUSSGA_welcome_${slug}.png`;
}

/* ---------------- asset loading ---------------- */

function loadImage(src: string, timeoutMs = 8000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let done = false;
    const img = new Image();
    const finish = (v: HTMLImageElement | null) => { if (!done) { done = true; resolve(v); } };
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    window.setTimeout(() => finish(null), timeoutMs);
    img.src = src;
  });
}

async function warmFonts() {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts || typeof fonts.load !== "function") return;
  const specs = ['600 50px "Cormorant Garamond"', 'italic 500 26px "Cormorant Garamond"', '430 23px Inter', '650 13px Montserrat'];
  try {
    await Promise.race([
      Promise.all(specs.map((s) => fonts.load(s, "Aa").catch(() => []))),
      new Promise((resolve) => window.setTimeout(resolve, 6000)),
    ]);
  } catch { /* system fonts will be used */ }
}

/* ---------------- drawing helpers ---------------- */

type Ctx = CanvasRenderingContext2D;

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function upper(text: string) {
  return /[ıİğĞşŞ]/.test(text) ? text.toLocaleUpperCase("tr") : text.toUpperCase();
}

function spacedWidth(ctx: Ctx, text: string, spacing: number) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}

/** Centered text with manual letter-spacing (canvas letterSpacing is not available everywhere). Arabic is never spaced. */
function drawSpaced(ctx: Ctx, text: string, cx: number, baseline: number, spacing: number) {
  ctx.textAlign = "left";
  if (ARABIC_RE.test(text) || spacing === 0) {
    const w = ctx.measureText(text).width;
    ctx.fillText(text, cx - w / 2, baseline);
    return;
  }
  let x = cx - spacedWidth(ctx, text, spacing) / 2;
  for (const ch of text) {
    ctx.fillText(ch, x, baseline);
    x += ctx.measureText(ch).width + spacing;
  }
}

/** Fit a single line into maxW by shrinking the font, then by ellipsis. */
function fitFont(ctx: Ctx, text: string, maxW: number, build: (size: number) => string, start: number, min: number, spacingEm = 0): { size: number; text: string } {
  let size = start;
  const width = (t: string, s: number) => {
    ctx.font = build(s);
    return ARABIC_RE.test(t) || !spacingEm ? ctx.measureText(t).width : spacedWidth(ctx, t, s * spacingEm);
  };
  while (size > min && width(text, size) > maxW) size -= 1;
  let out = text;
  if (width(out, size) > maxW) {
    while (out.length > 1 && width(`${out}…`, size) > maxW) out = out.slice(0, -1).trimEnd();
    out = `${out}…`;
  }
  ctx.font = build(size);
  return { size, text: out };
}

type Run = { text: string; strong: boolean };

function parseRuns(paragraph: string): Run[] {
  return paragraph.split("**").map((text, i) => ({ text, strong: i % 2 === 1 })).filter((r) => r.text);
}

function wrapRuns(ctx: Ctx, runs: Run[], maxW: number, size: number): { text: string; strong: boolean; w: number }[][] {
  const words: { text: string; strong: boolean; w: number }[] = [];
  const fontFor = (strong: boolean) => `${strong ? 650 : 430} ${size}px ${SANS}`;
  for (const run of runs) {
    ctx.font = fontFor(run.strong);
    for (const w of run.text.split(/\s+/).filter(Boolean)) words.push({ text: w, strong: run.strong, w: ctx.measureText(w).width });
  }
  const space = (ctx.font = fontFor(false), ctx.measureText(" ").width);
  const lines: { text: string; strong: boolean; w: number }[][] = [];
  let cur: { text: string; strong: boolean; w: number }[] = [];
  let curW = 0;
  for (const word of words) {
    const add = cur.length ? space + word.w : word.w;
    if (cur.length && curW + add > maxW) {
      lines.push(cur);
      cur = [word];
      curW = word.w;
    } else {
      cur.push(word);
      curW += add;
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}

const LEAF_PATHS = [
  "M16.2 28.5c.4-7.2 3.2-13.4 12-17.2-1.2 6.8-5.2 12.2-12 16.2z",
  "M15.6 27.8C9.2 22.4 5 16.2 4.2 8.8c6.4 1.2 11.2 5.6 14.2 12.2-1.2 2.2-2 4.4-2.8 6.8z",
  "M15.8 27.5c.2-6.2 2.4-11.6 8.6-15.4",
];
const WA_PATH = "M12.04 2C6.5 2 2 6.36 2 11.76c0 1.72.46 3.4 1.34 4.88L2 22l5.52-1.44a10.2 10.2 0 0 0 4.52 1.08h.04c5.54 0 10.04-4.36 10.04-9.76C22.12 6.36 17.58 2 12.04 2zm0 17.84c-1.4 0-2.78-.36-4-1.06l-.28-.16-3.28.86.88-3.18-.18-.3a8.07 8.07 0 0 1-1.26-4.28c0-4.4 3.7-7.98 8.14-7.98 4.34 0 8.14 3.58 8.14 7.98 0 4.4-3.8 7.98-8.16 7.98zm4.46-5.98c-.24-.12-1.44-.7-1.66-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.02-.36-1.94-1.16-.72-.62-1.2-1.38-1.34-1.62-.14-.24-.02-.36.1-.48.12-.12.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.28-.74-1.76-.2-.46-.4-.4-.54-.4h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32 1 2.48.12.16 1.7 2.6 4.12 3.64.58.24 1.02.38 1.38.5.58.18 1.1.16 1.52.1.46-.06 1.44-.58 1.64-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28z";

function drawLeaf(ctx: Ctx, cx: number, cy: number, size: number, color: string) {
  if (typeof Path2D === "undefined") return;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  const s = size / 32;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(LEAF_PATHS[0]));
  ctx.globalAlpha = 0.85;
  ctx.fill(new Path2D(LEAF_PATHS[1]));
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.stroke(new Path2D(LEAF_PATHS[2]));
  ctx.restore();
}

function drawWaIcon(ctx: Ctx, x: number, cy: number, size: number, color: string) {
  if (typeof Path2D === "undefined") return;
  ctx.save();
  ctx.translate(x, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(WA_PATH));
  ctx.restore();
}

function drawCover(ctx: Ctx, img: HTMLImageElement, cx: number, cy: number, r: number) {
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 3; // faces sit slightly above centre
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, Math.max(0, sy), side, side, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/* ---------------- the card ---------------- */

export async function renderWelcomeCanvas(input: WelcomeInput): Promise<HTMLCanvasElement> {
  const [logo, photo] = await Promise.all([
    loadImage(`${import.meta.env.BASE_URL}brand/fussga-logo.png`),
    loadImage(teamPhoto(input.sender)),
    warmFonts(),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WELCOME_W;
  canvas.height = WELCOME_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.direction = "ltr";
  ctx.textBaseline = "alphabetic";

  // Crimson field
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(0, 0, WELCOME_W, WELCOME_H);

  // Card with a soft gold ring, gold border and corner marks
  const cardX = 48, cardY = 48, cardW = WELCOME_W - 96, cardH = 1218;
  ctx.fillStyle = "rgba(196,163,90,0.22)";
  roundRectPath(ctx, cardX - 8, cardY - 8, cardW + 16, cardH + 16, 36);
  ctx.fill();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  const m = 18, L = 28;
  const corner = (x: number, y: number, dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * L, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * L);
    ctx.stroke();
  };
  corner(cardX + m, cardY + m, 1, 1);
  corner(cardX + cardW - m, cardY + m, -1, 1);
  corner(cardX + m, cardY + cardH - m, 1, -1);
  corner(cardX + cardW - m, cardY + cardH - m, -1, -1);

  const cx = WELCOME_W / 2;
  const maxW = 860;

  // ----- measure content (everything is centred vertically) -----
  const greeting = greetingFor(input.name);
  const company = shortCompanyName(input.company);
  const bodySize = 23;
  const bodyLH = Math.round(bodySize * 1.58);
  const paraGap = Math.round(bodySize * 0.85);
  const bodyBlocks = WELCOME_BODY.map((p) => wrapRuns(ctx, parseRuns(p), maxW, bodySize));
  const bodyH = bodyBlocks.reduce((s, lines) => s + lines.length * bodyLH, 0) + paraGap * (bodyBlocks.length - 1);

  const logoH = 118;
  const logoW = logo ? Math.round(logoH * (logo.naturalWidth / logo.naturalHeight)) : 0;
  const photoR = 54;
  const heights = {
    logo: logoH,
    gap1: 22,
    orn: 36,
    gap2: 24,
    kicker: 16,
    gap3: 26,
    greet: 58,
    comp: company ? 8 + 26 : 0,
    gap4: 28,
    body: bodyH,
    gap5: 34,
    closing: 30,
    gap6: 14,
    photo: photoR * 2 + 8,
    gap7: 14,
    name: 40,
    co: 8 + 14,
  };
  const total = Object.values(heights).reduce((a, b) => a + b, 0);
  let y = cardY + (cardH - total) / 2;

  // Logo
  if (logo) ctx.drawImage(logo, cx - logoW / 2, y, logoW, logoH);
  else {
    ctx.fillStyle = GOLD_DEEP;
    ctx.font = `700 84px ${SERIF}`;
    ctx.textAlign = "center";
    ctx.fillText("FUSSGA", cx, y + 84);
    ctx.font = `650 16px ${CAPS}`;
    ctx.fillStyle = INK;
    drawSpaced(ctx, "FUSSGA AGROFOODS", cx, y + 112, 3);
  }
  y += heights.logo + heights.gap1;

  // Ornament: hairlines + leaf
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  const oy = y + heights.orn / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 140, oy); ctx.lineTo(cx - 34, oy);
  ctx.moveTo(cx + 34, oy); ctx.lineTo(cx + 140, oy);
  ctx.stroke();
  drawLeaf(ctx, cx, oy, 36, GOLD);
  y += heights.orn + heights.gap2;

  // Kicker
  ctx.fillStyle = GOLD_DEEP;
  ctx.font = `650 13px ${CAPS}`;
  drawSpaced(ctx, "FOOD AFRICA 2026  ·  CAIRO", cx, y + 13, 13 * 0.22);
  y += heights.kicker + heights.gap3;

  // Greeting (shrinks for long names)
  ctx.fillStyle = INK;
  const g = fitFont(ctx, greeting, maxW, (s) => `600 ${s}px ${SERIF}`, 50, 28);
  ctx.textAlign = "center";
  ctx.fillText(g.text, cx, y + 42);
  y += heights.greet;

  // Company (short)
  if (company) {
    y += 8;
    ctx.fillStyle = CRIMSON;
    const text = upper(company);
    const c = fitFont(ctx, text, maxW, (s) => `600 ${s}px ${CAPS}`, 20, 13, 0.12);
    drawSpaced(ctx, c.text, cx, y + 20, ARABIC_RE.test(c.text) ? 0 : c.size * 0.12);
    y += 26;
  }
  y += heights.gap4;

  // Body
  bodyBlocks.forEach((lines, bi) => {
    for (const line of lines) {
      ctx.font = `430 ${bodySize}px ${SANS}`;
      const space = ctx.measureText(" ").width;
      const lineW = line.reduce((s, w, i) => s + w.w + (i ? space : 0), 0);
      let x = cx - lineW / 2;
      ctx.textAlign = "left";
      for (const w of line) {
        ctx.font = `${w.strong ? 650 : 430} ${bodySize}px ${SANS}`;
        ctx.fillStyle = w.strong ? CRIMSON : INK;
        ctx.fillText(w.text, x, y + bodySize + 4);
        x += w.w + space;
      }
      y += bodyLH;
    }
    if (bi < bodyBlocks.length - 1) y += paraGap;
  });
  y += heights.gap5;

  // Sign-off
  ctx.fillStyle = INK;
  ctx.font = `italic 500 26px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText("With warm regards,", cx, y + 24);
  y += heights.closing + heights.gap6;

  // Sender photo in a gold ring
  const pcy = y + photoR + 4;
  ctx.beginPath();
  ctx.arc(cx, pcy, photoR + 4, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  if (photo) drawCover(ctx, photo, cx, pcy, photoR);
  else {
    ctx.beginPath();
    ctx.arc(cx, pcy, photoR, 0, Math.PI * 2);
    ctx.fillStyle = CRIMSON;
    ctx.fill();
    ctx.fillStyle = GOLD_BRIGHT;
    ctx.font = `600 54px ${SERIF}`;
    ctx.textAlign = "center";
    ctx.fillText(senderDisplayName(input.sender).charAt(0), cx, pcy + 18);
  }
  y += heights.photo + heights.gap7;

  // Sender name + company
  ctx.fillStyle = CRIMSON;
  const n = fitFont(ctx, senderDisplayName(input.sender), maxW, (s) => `650 ${s}px ${SERIF}`, 38, 24);
  ctx.textAlign = "center";
  ctx.fillText(n.text, cx, y + 32);
  y += heights.name + 8;
  ctx.fillStyle = GOLD_DEEP;
  ctx.font = `650 13px ${CAPS}`;
  drawSpaced(ctx, "FUSSGA AGROFOODS", cx, y + 11, 13 * 0.16);

  // Footer on the crimson field
  const fy = cardY + cardH + 8 + 38;
  const wa = `WhatsApp +${DEFAULT_DEEP_CHECK_WHATSAPP.slice(0, 2)} ${DEFAULT_DEEP_CHECK_WHATSAPP.slice(2, 5)} ${DEFAULT_DEEP_CHECK_WHATSAPP.slice(5, 8)} ${DEFAULT_DEEP_CHECK_WHATSAPP.slice(8)}`;
  ctx.fillStyle = GOLD_BRIGHT;
  ctx.font = `700 13px ${CAPS}`;
  const brand = "FUSSGA AGROFOODS";
  const brandW = spacedWidth(ctx, brand, 13 * 0.14);
  ctx.font = `500 18px ${SANS}`;
  const waW = ctx.measureText(wa).width;
  const iconW = 22, gap = 14, dot = 8;
  const totalW = brandW + gap + dot + gap + iconW + 8 + waW;
  let fx = cx - totalW / 2;
  ctx.font = `700 13px ${CAPS}`;
  ctx.textAlign = "left";
  for (const ch of brand) { ctx.fillText(ch, fx, fy + 5); fx += ctx.measureText(ch).width + 13 * 0.14; }
  fx = fx - 13 * 0.14 + gap;
  ctx.globalAlpha = 0.7;
  ctx.font = `500 18px ${SANS}`;
  ctx.fillText("·", fx, fy + 6);
  ctx.globalAlpha = 1;
  fx += dot + gap;
  drawWaIcon(ctx, fx, fy, iconW, GOLD_BRIGHT);
  fx += iconW + 8;
  ctx.fillText(wa, fx, fy + 6);

  return canvas;
}

/** PNG blob from a canvas. toBlob first, data-URL fallback (older/odd WebKit builds). */
export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const viaDataUrl = () => {
      try {
        const url = canvas.toDataURL("image/png");
        const bin = atob(url.split(",")[1] ?? "");
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: "image/png" }));
      } catch (error) { reject(error); }
    };
    try {
      canvas.toBlob((blob) => {
        if (settled) return;
        settled = true;
        if (blob) resolve(blob); else viaDataUrl();
      }, "image/png");
      window.setTimeout(() => { if (!settled) { settled = true; viaDataUrl(); } }, 4000);
    } catch { settled = true; viaDataUrl(); }
  });
}
