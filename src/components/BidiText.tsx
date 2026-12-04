import type { CSSProperties, ReactNode } from "react";

/**
 * Text rendering that survives html2canvas (used for the PDF raster).
 *
 * html2canvas does not apply the Unicode bidi algorithm / isolates the way browsers do:
 *  - a numeric range inside Arabic text can be drawn reversed ("35–15 مم"), and the unit
 *    can jump to the wrong side;
 *  - parentheses around Latin text inside (or next to) Arabic get mirrored: ")IQF(".
 * Fix: use layout instead of bidi. Each run is its own inline box with an explicit
 * direction, so the painted order is the DOM order regardless of the surrounding direction.
 */

const AR = /[\u0600-\u06FF]/;
const BIDI_CONTROLS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Numeric range (15–35) + optional trailing unit, or a parenthesised group.
const TOKEN = /(\d+(?:[.,]\d+)?\s*[–—−-]\s*\d+(?:[.,]\d+)?)(?:\s*(mm|مم|سم|cm))?|(\([^()]{0,60}\))|([\uFF08][^\uFF09]{0,60}[\uFF09])/g;

const run: CSSProperties = { display: "inline-block", unicodeBidi: "isolate", whiteSpace: "pre-wrap" };

export function BidiText({ text, paraDir }: { text: string | null | undefined; paraDir?: "rtl" | "ltr" }) {
  const value = (text ?? "").replace(BIDI_CONTROLS, "");
  if (!value) return null;
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of value.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (start > last) out.push(<Plain key={key++} text={value.slice(last, start)} />);
    if (m[1]) {
      const nums = m[1].replace(/\s+/g, "");
      out.push(
        <span
          key={key++}
          dir="ltr"
          data-bidi="range"
          // html2canvas ignores `direction: rtl` on flex containers and always lays flex
          // items out left-to-right in DOM order. So control the order with DOM order, flex LTR:
          // LTR paragraph: DOM [numbers, unit] -> painted "15–35 mm"
          // RTL paragraph: DOM [unit, numbers] -> painted left->right "مم 15–35"; the numbers are on
          //   the right edge of the box, next to the preceding Arabic word, so it reads "أحجام 15–35 مم".
          style={{ ...run, display: "inline-flex", flexDirection: "row", alignItems: "baseline", direction: "ltr" }}
        >
          {m[2] && paraDir === "rtl" && <span dir="rtl" style={{ direction: "rtl" }}>{m[2]}&nbsp;</span>}
          <span dir="ltr" style={{ direction: "ltr" }}>{nums}</span>
          {m[2] && paraDir !== "rtl" && <span dir="ltr" style={{ direction: "ltr" }}>&nbsp;{m[2]}</span>}
        </span>,
      );
    } else {
      const paren = m[3] ?? m[4];
      // Parentheses: keep them as typed, in LTR order, as one atomic box.
      out.push(
        <span key={key++} dir="ltr" data-bidi="paren" style={{ ...run, direction: "ltr" }}>
          {paren}
        </span>,
      );
    }
    last = start + m[0].length;
  }
  if (last < value.length) out.push(<Plain key={key++} text={value.slice(last)} />);
  return <>{out}</>;
}

function Plain({ text }: { text: string }) {
  // Latin / number / phone / email runs get an explicit LTR box; everything else (Arabic,
  // punctuation, spaces) flows with the paragraph direction.
  const hasArabic = AR.test(text);
  const hasLtr = /[A-Za-z0-9@]/.test(text);
  if (!hasArabic && hasLtr) {
    return <span dir="ltr" style={{ ...run, direction: "ltr" }}>{text}</span>;
  }
  return <span>{text}</span>;
}

/** Paragraph direction from the first strong character (same rule browsers use for dir=auto). */
export function autoDir(text: string | null | undefined): "rtl" | "ltr" {
  for (const ch of (text ?? "").replace(BIDI_CONTROLS, "")) {
    if (AR.test(ch)) return "rtl";
    if (/[A-Za-z\u00C0-\u024F]/.test(ch)) return "ltr";
  }
  return "ltr";
}

/** A block of free text with paragraph direction chosen from its content. */
export function BidiBlock({ text, style }: { text: string | null | undefined; style?: CSSProperties }) {
  const dir = autoDir(text);
  return (
    <div dir={dir} style={{ ...style, textAlign: dir === "rtl" ? "right" : "left" }}>
      <BidiText text={text} paraDir={dir} />
    </div>
  );
}
