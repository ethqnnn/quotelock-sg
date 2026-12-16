import {
  glyphTransform,
  MARK_BOTTOM_BAR,
  MARK_GRID,
  MARK_TILE_RADIUS,
  MARK_TOP_BAR,
  markStroke,
} from "@/lib/brand-mark";
import { markColor } from "@/lib/tokens";

/** The SlotLock SG mark (Stacked S) as an inline SVG. Decorative unless `title` is given. */
export function Mark({ size, title, className }: { size: number; title?: string; className?: string }) {
  const w = markStroke(size);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${MARK_GRID} ${MARK_GRID}`}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      <rect width={MARK_GRID} height={MARK_GRID} rx={MARK_TILE_RADIUS} fill={markColor.tile} />
      <g transform={glyphTransform("tile")} fill="none" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
        <path d={MARK_TOP_BAR} stroke={markColor.top} />
        <path d={MARK_BOTTOM_BAR} stroke={markColor.bottom} />
      </g>
    </svg>
  );
}
