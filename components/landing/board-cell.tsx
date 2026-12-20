import type { Cell, CellState } from "@/lib/landing";

const FILL: Record<CellState, string> = {
  locked: "bg-lock text-lock-ink",
  held: "bg-held text-held-ink",
  claim: "bg-held-light text-held-ink ring-2 ring-inset ring-amber-ink",
  open: "bg-surface text-open-ink ring-1 ring-inset ring-line",
};

/**
 * One slot on a landing-page board. Colour is never the only signal: screen readers get the state as
 * words (the app's own board words), and the legend names each fill.
 */
export function BoardCell({ cell, words, big = false }: { cell: Cell; words: Record<CellState, string>; big?: boolean }) {
  const fill = big && cell.state === "open" ? "bg-mist text-open-ink" : FILL[cell.state];
  return (
    <span
      className={`relative flex items-center overflow-hidden rounded-cell font-bold leading-tight motion-safe:transition-colors motion-safe:duration-300 ${fill} ${
        big ? "min-h-[54px] px-[7px] py-1 text-caption whitespace-nowrap" : "min-h-[46px] px-[7px] py-[5px] text-caption [overflow-wrap:anywhere]"
      }`}
    >
      <span className={big ? "truncate" : ""}>{cell.name}</span>
      <span className="sr-only">{cell.name ? `, ${words[cell.state]}` : words.open}</span>
    </span>
  );
}
