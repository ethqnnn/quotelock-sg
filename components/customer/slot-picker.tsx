"use client";

import { Fragment } from "react";
import { useI18n } from "@/components/i18n/provider";
import { dayLabel, slotKey, SLOT_WINDOWS, windowInfo, type Slot } from "@/lib/slots";

/**
 * The contractor's open times as a small grid: one row per day, one column per window (morning,
 * afternoon, late afternoon), like the contractor's board. Only open slots are buttons; a window that
 * is not open leaves its cell empty. Every button's label says the full day and time.
 */
export function SlotPicker({ slots, onPick, busyKey }: { slots: Slot[]; onPick: (s: Slot) => void; busyKey: string | null }) {
  const { lang, t } = useI18n();
  const open = new Set(slots.map(slotKey));
  const days = [...new Set(slots.map((s) => s.date))];
  return (
    // One grid for every row, so the three time columns line up from day to day.
    <div role="group" aria-label={t.customer.pickTitle} className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-center gap-x-1.5 gap-y-2">
      <span aria-hidden />
      {SLOT_WINDOWS.map((w) => (
        <span key={w} aria-hidden className="self-end text-center text-caption leading-tight text-sub">
          {windowInfo(w, lang).name}
        </span>
      ))}
      {days.map((date) => (
        <Fragment key={date}>
          <span className="pr-1 text-secondary leading-tight font-bold">{dayLabel(date, lang)}</span>
          {SLOT_WINDOWS.map((w) => {
            const s = { date, window: w };
            const key = slotKey(s);
            if (!open.has(key)) return <span key={key} aria-hidden className="min-h-12 rounded-btn bg-mist/60" />;
            const range = windowInfo(w, lang).range;
            const busy = busyKey === key;
            return (
              <button
                key={key}
                type="button"
                disabled={busyKey !== null}
                aria-label={`${dayLabel(date, lang)}, ${range}`}
                onClick={() => onPick(s)}
                className="min-h-12 rounded-btn bg-surface px-0.5 text-center text-small leading-tight font-bold tracking-tight text-ink ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:ring-pine disabled:opacity-60"
              >
                {busy ? (
                  t.customer.moving
                ) : (
                  // "9am –" over "12pm": two even lines in every language, never three.
                  <>
                    <span className="block whitespace-nowrap">{range.split(" – ")[0]} –</span>
                    <span className="block whitespace-nowrap">{range.split(" – ")[1]}</span>
                  </>
                )}
              </button>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
