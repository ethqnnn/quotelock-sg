"use client";

import { useCallback, useMemo, useState } from "react";
import { Toast, type ToastData } from "@/components/ui/toast";
import { groupQuotes, QUOTE_GROUPS, type QuoteGroup } from "@/lib/pipeline";
import type { Quote } from "@/lib/types";
import { AppPage, PageHeader } from "./app-shell";
import { QuoteItem, type QuoteContext } from "./quote-item";

type Filter = QuoteGroup | "all";
const DONE_PREVIEW = 5;

/** Every quote, grouped: Needs you, Waiting, Booked, Done. Each row has its ⋯ sheet (preview, invoice, cancel). */
export function QuotesView({
  quotes,
  ctx,
  onUpdated,
  initialFilter = "all",
}: {
  quotes: Quote[];
  ctx: QuoteContext;
  onUpdated: (q: Quote) => void;
  initialFilter?: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [showAllDone, setShowAllDone] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const groups = useMemo(() => groupQuotes(quotes, new Date(ctx.nowMs), ctx.offsetMs ?? 0), [quotes, ctx.nowMs, ctx.offsetMs]);
  const shown = filter === "all" ? QUOTE_GROUPS : QUOTE_GROUPS.filter((g) => g.id === filter);
  const prominentId = groups.action.find((q) => q.status === "deposit_claimed")?.id;

  function updated(q: Quote, t?: ToastData) {
    onUpdated(q);
    if (t) setToast(t);
  }

  return (
    <AppPage>
      <PageHeader title="Quotes" back="home" />
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Show">
        {[{ id: "all" as const, label: "All" }, ...QUOTE_GROUPS].map((g) => {
          const on = filter === g.id;
          const count = g.id === "all" ? quotes.length : groups[g.id].length;
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(g.id)}
              className={`chip shrink-0 whitespace-nowrap ${on ? "chip-on" : "chip-off"}`}
            >
              {g.label} <span className={`ml-1.5 font-medium ${on ? "text-white/80" : "text-sub"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 flex flex-col gap-8">
        {shown.map((g) => {
          let list = groups[g.id];
          if (filter === "all" && list.length === 0 && g.id !== "action") return null;
          const hidden = g.id === "done" && !showAllDone && filter === "all" ? Math.max(0, list.length - DONE_PREVIEW) : 0;
          if (hidden) list = list.slice(0, DONE_PREVIEW);
          return (
            <section key={g.id} aria-labelledby={`group-${g.id}`}>
              <h2 id={`group-${g.id}`} className="text-section font-bold">
                {g.label} <span className="text-base font-medium text-sub">{groups[g.id].length}</span>
              </h2>
              {list.length === 0 ? (
                <p className="border-b border-line py-4 text-base text-sub">{g.empty}</p>
              ) : (
                <ul className="flex flex-col">
                  {list.map((q) => (
                    <QuoteItem key={q.id} quote={q} ctx={ctx} onUpdated={updated} prominent={q.id === prominentId} showMore />
                  ))}
                </ul>
              )}
              {hidden > 0 && (
                <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setShowAllDone(true)}>
                  Show {hidden} more
                </button>
              )}
            </section>
          );
        })}
      </div>
      <Toast toast={toast} onClose={closeToast} />
    </AppPage>
  );
}
