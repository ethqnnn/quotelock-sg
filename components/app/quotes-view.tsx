"use client";

import { useCallback, useMemo, useState } from "react";
import { useT } from "@/components/i18n/provider";
import { Button } from "@/components/ui/button";
import { Toast, type ToastData } from "@/components/ui/toast";
import { groupQuotes, QUOTE_GROUPS, type QuoteGroup } from "@/lib/pipeline";
import type { Quote } from "@/lib/types";
import { AppPage, PageHeader } from "./app-shell";
import { QuoteItem, type QuoteContext } from "./quote-item";
import { returningQuoteIds } from "@/lib/repeat";

type Filter = QuoteGroup | "all";
const DONE_PREVIEW = 5;

/** Every quote, grouped: Needs you, Waiting, Booked, Done. Each row has its ⋯ sheet (preview, invoice, cancel). */
export function QuotesView({
  quotes,
  ctx,
  onUpdated,
  initialFilter = "all",
  doneTotal,
  onLoadOlder,
}: {
  quotes: Quote[];
  ctx: QuoteContext;
  onUpdated: (q: Quote) => void;
  initialFilter?: Filter;
  /** Every finished job, loaded or not (the real app loads them 100 at a time). */
  doneTotal?: number;
  /** Loads the next page of finished jobs; resolves false on failure. Absent when all are loaded. */
  onLoadOlder?: () => Promise<boolean>;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const t = useT();
  const g = t.groups;
  const label = (id: Filter) => (id === "all" ? g.all : g[id]);
  const empty = (id: QuoteGroup) => g[`${id}Empty`];
  const [showAllDone, setShowAllDone] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const closeToast = useCallback(() => setToast(null), []);
  const groups = useMemo(() => groupQuotes(quotes, new Date(ctx.nowMs), ctx.offsetMs ?? 0), [quotes, ctx.nowMs, ctx.offsetMs]);
  const shown = filter === "all" ? QUOTE_GROUPS : QUOTE_GROUPS.filter((g) => g.id === filter);
  const returning = useMemo(() => returningQuoteIds(quotes, new Date(ctx.nowMs), ctx.groupByName), [quotes, ctx.nowMs, ctx.groupByName]);
  /** Finished jobs not loaded yet still count in the totals. */
  const doneCount = Math.max(doneTotal ?? 0, groups.done.length);
  const countOf = (id: Filter) => (id === "all" ? quotes.length - groups.done.length + doneCount : id === "done" ? doneCount : groups[id].length);

  async function loadOlder() {
    if (!onLoadOlder || loadingOlder) return;
    setLoadingOlder(true);
    setOlderFailed(false);
    const ok = await onLoadOlder();
    setOlderFailed(!ok);
    setLoadingOlder(false);
  }
  const prominentId = groups.action.find((q) => q.status === "deposit_claimed")?.id;

  function updated(q: Quote, t?: ToastData) {
    onUpdated(q);
    if (t) setToast(t);
  }

  return (
    <AppPage>
      <PageHeader title={t.nav.quotes} back="home" />
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={g.show}>
        {(["all", ...QUOTE_GROUPS.map((x) => x.id)] as Filter[]).map((id) => {
          const on = filter === id;
          const count = countOf(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(id)}
              className={`chip shrink-0 whitespace-nowrap ${on ? "chip-on" : "chip-off"}`}
            >
              {label(id)} <span className={`ml-1.5 font-medium ${on ? "text-white/80" : "text-sub"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 flex flex-col gap-8">
        {shown.map(({ id }) => {
          let list = groups[id];
          if (filter === "all" && list.length === 0 && id !== "action") return null;
          const hidden = id === "done" && !showAllDone && filter === "all" ? Math.max(0, list.length - DONE_PREVIEW) : 0;
          if (hidden) list = list.slice(0, DONE_PREVIEW);
          return (
            <section key={id} aria-labelledby={`group-${id}`}>
              <h2 id={`group-${id}`} className="text-section font-bold">
                {label(id)} <span className="text-base font-medium text-sub">{countOf(id)}</span>
              </h2>
              {list.length === 0 ? (
                <p className="border-b border-line py-4 text-base text-sub">{empty(id)}</p>
              ) : (
                <ul className="flex flex-col">
                  {list.map((q) => (
                    <QuoteItem key={q.id} quote={q} ctx={ctx} onUpdated={updated} prominent={q.id === prominentId} returning={returning.has(q.id)} showMore />
                  ))}
                </ul>
              )}
              {hidden > 0 && (
                <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setShowAllDone(true)}>
                  {g.showMore(hidden)}
                </button>
              )}
              {id === "done" && hidden === 0 && onLoadOlder && (
                <>
                  <Button variant="ghost" className="mt-2 w-full" busy={loadingOlder} disabled={loadingOlder} onClick={loadOlder}>
                    {g.showOlder}
                  </Button>
                  {olderFailed && (
                    <p role="alert" className="text-secondary mt-2 font-medium text-red">
                      {t.common.offline}
                    </p>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>
      <Toast toast={toast} onClose={closeToast} />
    </AppPage>
  );
}
