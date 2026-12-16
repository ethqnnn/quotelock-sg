/**
 * The SlotLock SG mark ("Stacked S"): an S built from two stacked slot bars on an ink tile.
 * The top bar is accent (the deposit), the bottom bar is paper (the job).
 *
 * The single source of the mark's geometry. Used by components/brand/mark.tsx (in the UI) and by
 * scripts/generate-brand-assets.ts (icon.svg, favicon.ico, apple-icon, PWA icons, share image).
 */
import { markColor } from "./tokens";

/** 64x64 design grid. */
export const MARK_GRID = 64;
export const MARK_TILE_RADIUS = 15;
/** The S is drawn 2 units low on the grid; this lifts it to the optical centre. */
export const GLYPH_OFFSET_Y = -2;
/** How much the S shrinks in the maskable icon (kept inside the safe zone; see tests/brand.test.ts). */
export const MASKABLE_SCALE = 0.78;
export const MARK_TOP_BAR = "M47 17H25.5a8.5 8.5 0 0 0 0 17H32";
export const MARK_BOTTOM_BAR = "M32 34h6.5a8.5 8.5 0 0 1 0 17H17";

/** Bars are a touch heavier at favicon sizes so they do not blur together. */
export function markStroke(px: number): number {
  return px <= 32 ? 11 : 10;
}

export type MarkVariant =
  /** Rounded tile with transparent corners: UI, favicon, PWA "any" icons. */
  | "tile"
  /** Square, no transparency: Apple touch icon (iOS rounds the corners itself). */
  | "square"
  /** Square with the S inside the maskable safe zone (inner 80% circle): Android adaptive icons. */
  | "maskable";

/** Transform for the S group, per variant. */
export function glyphTransform(variant: MarkVariant): string {
  // Centre the S on (32, 32), then shrink it into the maskable safe zone (radius 25.6 on the 64 grid).
  if (variant === "maskable") return `translate(32 32) scale(${MASKABLE_SCALE}) translate(-32 ${-32 + GLYPH_OFFSET_Y})`;
  return `translate(0 ${GLYPH_OFFSET_Y})`;
}

/** The mark as a standalone SVG document string (for files and generated images). */
export function markSvg({ px = 64, variant = "tile" }: { px?: number; variant?: MarkVariant } = {}): string {
  const w = markStroke(px);
  const rx = variant === "tile" ? MARK_TILE_RADIUS : 0;
  const bar = (d: string, fill: string) =>
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${MARK_GRID} ${MARK_GRID}">`,
    `<rect width="${MARK_GRID}" height="${MARK_GRID}" rx="${rx}" fill="${markColor.tile}"/>`,
    `<g transform="${glyphTransform(variant)}">`,
    bar(MARK_TOP_BAR, markColor.top),
    bar(MARK_BOTTOM_BAR, markColor.bottom),
    `</g></svg>`,
  ].join("");
}
