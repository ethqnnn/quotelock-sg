/**
 * Browser-only helpers for the pictures the customer page makes on the phone itself (the PayNow QR
 * and the warranty card): nothing is uploaded or stored on a server.
 *
 * Chinese and Tamil come from Noto Sans SC / Noto Sans Tamil, which the page loads only when needed
 * (split by unicode range). A canvas does not wait for fonts, so every drawing first loads the exact
 * characters it will draw, then checks each one against the "missing glyph" box.
 */

/** The page's own fonts (Atkinson, then Noto SC, then Noto Tamil), read from next/font's CSS variables. */
export function fontFamilies(): string {
  const css = getComputedStyle(document.documentElement);
  return ["--font-atkinson", "--font-noto-sc", "--font-noto-tamil"]
    .map((v) => css.getPropertyValue(v).trim())
    .filter(Boolean)
    .join(", ");
}

/** The stack to draw with: the page's fonts, then the system's. */
export function fontStack(): string {
  return `${fontFamilies()}, sans-serif`;
}

export const fontSpec = (weight: 400 | 700, px: number, stack: string) => `${weight} ${px}px ${stack}`;

/** Loads the font files that cover `text` at each weight; resolves when they are ready (or after `timeoutMs`). */
export async function loadFontsFor(text: string, stack: string, timeoutMs = 8000): Promise<void> {
  if (!("fonts" in document)) return;
  const chars = Array.from(new Set(Array.from(text))).join("");
  const loads = ([400, 700] as const).map((w) => document.fonts.load(fontSpec(w, 32, stack), chars).catch(() => []));
  await Promise.race([Promise.all(loads).then(() => document.fonts.ready), new Promise((r) => setTimeout(r, timeoutMs))]);
}

/**
 * Characters in `text` that would draw as a missing-glyph box. Each one is drawn twice, with the page's
 * fonts followed by two different system fallbacks (monospace, then serif). A character our fonts (or
 * the one system font for its script) really contain draws the same both times; a missing one falls
 * through to each fallback's own box, and the two pictures differ.
 */
export function missingGlyphs(text: string, weight: 400 | 700, families = fontFamilies()): string[] {
  const size = 40;
  const canvas = document.createElement("canvas");
  canvas.width = size * 3;
  canvas.height = size * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  const draw = (s: string, fallback: string) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${weight} ${size}px ${families}, ${fallback}`;
    ctx.fillStyle = "#000";
    ctx.textBaseline = "middle";
    ctx.fillText(s, 4, size);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  };
  const same = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.length === b.length && a.every((v, i) => v === b[i]);
  const missing: string[] = [];
  for (const g of new Set(segment(text))) {
    if (/^\s+$/u.test(g) || /^[\p{Cf}\p{Mn}]+$/u.test(g)) continue;
    if (!same(draw(g, "monospace"), draw(g, "serif"))) missing.push(g);
  }
  return missing;
}

/** Splits into user-perceived characters, so Tamil vowel signs stay with their consonant. */
export function segment(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

/** Wraps `text` to `maxWidth`: at spaces where there are any, otherwise between characters (Chinese). */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  const tokens = text.split(/(\s+)/).filter((t) => t !== "");
  const push = (piece: string) => {
    const next = line + piece;
    if (ctx.measureText(next.trimEnd()).width <= maxWidth || line.trim() === "") {
      line = next;
      return true;
    }
    lines.push(line.trimEnd());
    line = piece.trimStart();
    return true;
  };
  for (const tok of tokens) {
    if (ctx.measureText(tok).width <= maxWidth) {
      push(tok);
      continue;
    }
    // A single word wider than the line (or Chinese with no spaces): break between characters.
    for (const g of segment(tok)) {
      if (line !== "" && ctx.measureText(line + g).width > maxWidth) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += g;
    }
  }
  if (line.trim() !== "") lines.push(line.trimEnd());
  return lines;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"));
}

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/**
 * Puts the picture on the phone. iPhones: the share sheet ("Save Image" puts it in Photos; a download
 * would go to Files, where a bank app cannot scan it). Elsewhere: a download, which Android shows in
 * the gallery.
 */
export async function savePicture(blob: Blob, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: "image/png" });
  if (isApple() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}

/** The share sheet with the picture where the phone supports it, else with the link, else copies the link. */
export async function sharePicture(blob: Blob, filename: string, text: string, url: string): Promise<"shared" | "copied" | "cancelled"> {
  const file = new File([blob], filename, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return "shared";
    }
    if (navigator.share) {
      await navigator.share({ text, url });
      return "shared";
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return "cancelled";
  }
  await navigator.clipboard?.writeText(url).catch(() => undefined);
  return "copied";
}
