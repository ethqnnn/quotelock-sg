"use client";

import { Check, Plus } from "lucide-react";
import { useI18n, useT } from "@/components/i18n/provider";
import { dayOfMonth, SLOT_WINDOWS, slotKey, slotLabel, weekdayShort, windowInfo, type CellState, type Slot } from "@/lib/slots";

export interface BoardCell {
  state: Exclude<CellState, "open">;
  /** Customer name shown in the cell. */
  name: string;
}

const CELL_BASE = "flex items-center overflow-hidden rounded-cell font-bold whitespace-nowrap transition-colors";
const STATE_CLASS: Record<CellState | "pick", string> = {
  locked: "bg-lock text-lock-ink",
  held: "bg-held text-held-ink",
  open: "bg-mist text-open-ink hover:bg-tint",
  pick: "border-2 border-pine bg-surface text-pine",
};

/**
 * The slot board: the week at a glance, and the time picker. Phones (`rows`): one row per day, three
 * window columns. Desktop (`columns`): one column per day, window rows with full names.
 * Open cells (and, when `canPickHeld`, held cells) call `onPick`. Every cell has an aria-label like
 * "Thu 17 Dec, 9am – 12pm: Mrs Tan".
 */
export function SlotBoard({
  days,
  cells,
  picked = null,
  onPick,
  layout,
  canPickHeld = false,
  pickMode = false,
  label,
}: {
  days: string[];
  /** Booked cells by slotKey. */
  cells: Map<string, BoardCell>;
  /** slotKey of the slot chosen for the quote being made. */
  picked?: string | null;
  onPick?: (slot: Slot) => void;
  layout: "rows" | "columns";
  canPickHeld?: boolean;
  /** Time picker: cells report aria-pressed (chosen or not). */
  pickMode?: boolean;
  label: string;
}) {
  const { lang, t } = useI18n();
  const b = t.board;
  function cell(date: string, w: (typeof SLOT_WINDOWS)[number]) {
    const key = slotKey({ date, window: w });
    const booked = cells.get(key);
    const isPick = picked === key;
    const kind: CellState | "pick" = isPick ? "pick" : booked ? booked.state : "open";
    const aria = `${slotLabel({ date, window: w }, lang)}: ${booked ? `${booked.name}, ${booked.state === "locked" ? b.lockedWord : b.heldWord}` : b.openSlot}${isPick ? `, ${b.chosen}` : ""}`;
    const size = layout === "rows" ? "h-[46px] justify-center px-1.5 text-caption" : "min-h-[58px] justify-start px-2.5 text-small";
    const content = isPick ? (
      <Check size={20} strokeWidth={3} aria-hidden className="mx-auto" />
    ) : booked ? (
      <span className="truncate">{booked.name}</span>
    ) : (
      <Plus size={18} strokeWidth={2} aria-hidden className={layout === "rows" ? "" : "mx-auto"} />
    );
    const clickable = onPick && (!booked || (booked.state === "held" && canPickHeld));
    const cls = `${CELL_BASE} ${size} ${STATE_CLASS[kind]}`;
    if (!clickable) {
      return (
        <span key={key} role="img" aria-label={aria} className={cls}>
          {content}
        </span>
      );
    }
    return (
      <button key={key} type="button" aria-label={aria} aria-pressed={pickMode ? isPick : undefined} className={`${cls} cursor-pointer`} onClick={() => onPick({ date, window: w })}>
        {content}
      </button>
    );
  }

  if (layout === "rows") {
    return (
      <div role="group" aria-label={label} className="flex flex-col gap-1.5">
        <div className="grid grid-cols-[58px_repeat(3,minmax(0,1fr))] gap-1.5" aria-hidden>
          <span />
          {SLOT_WINDOWS.map((w) => (
            <span key={w} className="text-center text-caption text-sub">
              {windowInfo(w, lang).short}
            </span>
          ))}
        </div>
        {days.map((date) => (
          <div key={date} className="grid grid-cols-[58px_repeat(3,minmax(0,1fr))] gap-1.5">
            <span className="flex flex-col justify-center leading-tight" aria-hidden>
              <span className="text-secondary font-bold">{weekdayShort(date, lang)}</span>
              <span className="text-caption text-sub">{dayOfMonth(date)}</span>
            </span>
            {SLOT_WINDOWS.map((w) => cell(date, w))}
          </div>
        ))}
      </div>
    );
  }

  const cols = { gridTemplateColumns: `120px repeat(${days.length}, minmax(0, 1fr))` };
  return (
    <div className="overflow-x-auto">
      <div role="group" aria-label={label} className="flex min-w-[560px] flex-col gap-1.5">
        <div className="grid gap-1.5" style={cols} aria-hidden>
          <span />
          {days.map((date) => (
            <span key={date} className="flex items-baseline gap-1.5 px-0.5">
              <span className="text-secondary font-bold">{weekdayShort(date, lang)}</span>
              <span className="text-small text-sub">{dayOfMonth(date)}</span>
            </span>
          ))}
        </div>
        {SLOT_WINDOWS.map((w) => (
          <div key={w} className="grid gap-1.5" style={cols}>
            <span className="flex flex-col justify-center leading-tight" aria-hidden>
              <span className="text-secondary font-bold">{windowInfo(w, lang).name}</span>
              <span className="text-caption text-sub">{windowInfo(w, lang).range}</span>
            </span>
            {days.map((date) => cell(date, w))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The three swatches under the board. */
export function Legend({ className = "" }: { className?: string }) {
  const t = useT();
  const item = (swatch: string, text: string) => (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`size-3.5 rounded ${swatch}`} />
      {text}
    </span>
  );
  return (
    <div className={`flex flex-wrap gap-x-4.5 gap-y-2 text-small text-sub ${className}`}>
      {item("bg-lock", t.board.locked)}
      {item("bg-held", t.board.held)}
      {item("bg-mist ring-1 ring-inset ring-line", t.board.open)}
    </div>
  );
}
