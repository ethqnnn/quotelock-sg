"use client";

import { useRef } from "react";

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

/**
 * Segmented control: a mist track with 4px padding; the selected segment is white with a faint
 * shadow. A real radio group: arrow keys move the choice, only the chosen segment is in the tab order.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  columns,
  className = "",
}: {
  options: SegmentOption<T>[];
  value: T | null;
  onChange: (v: T) => void;
  label?: string;
  labelledBy?: string;
  columns?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const index = options.findIndex((o) => o.value === value);

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (Math.max(index, 0) + step + options.length) % options.length;
    onChange(options[next].value);
    ref.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  }

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className={`grid gap-1 rounded-btn bg-mist p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (index === -1 && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-[9px] px-1 text-secondary font-bold text-ink transition-colors ${on ? "bg-surface shadow-segment" : "hover:bg-surface/50"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
