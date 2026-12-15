"use client";

import { CircleCheck, Inbox, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DashboardActions } from "@/lib/dashboard-types";
import { groupQuotes, QUOTE_GROUPS, type QuoteGroup } from "@/lib/pipeline";
import { HOUR_MS } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { QuoteRow } from "./quote-row";

type Filter = QuoteGroup | "all";
const DONE_PREVIEW = 5;

/** Keeps a list of quotes in sync after actions, and the clock fresh while the screen stays open. */
export function useLiveQuotes(initialQuotes: Quote[], initialNowMs: number) {
  const [quotes, setQuotes] = useState<Quote[]>(initialQuotes);
  const [nowMs, setNowMs] = useState(initialNowMs);

  // The server-rendered list is the source of truth after navigation or revalidation.
  const [prevInitial, setPrevInitial] = useState(initialQuotes);
  if (prevInitial !== initialQuotes) {
    setPrevInitial(initialQuotes);
    setQuotes(initialQuotes);
  }

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  function upsert(q: Quote) {
    setQuotes((prev) => {
      const i = prev.findIndex((x) => x.id === q.id);
      if (i === -1) return [q, ...prev];
      const next = prev.slice();
      next[i] = q;
      return next;
    });
  }
  return { quotes, nowMs, upsert };
}

/** A short confirmation that floats above the tab bar, then fades. */
export function Toast({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(t);
  }, [message, onClose]);
  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center lg:inset-x-auto lg:right-8 lg:bottom-8"
      role="status"
      aria-live="polite"
    >
      {message && (
        <div className="animate-rise pointer-events-auto flex w-full max-w-md items-start gap-2 rounded-md bg-ink p-3 text-sm text-paper shadow-raised">
          <CircleCheck size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <p className="flex-1">{message}</p>
          <button type="button" onClick={onClose} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center" aria-label="Dismiss">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

export function QuoteBoard({
  quotes,
  nowMs,
  onUpdated,
  actions,
  companyName,
  linkBase,
  previewBase,
  initialFilter = "all",
  demo = false,
}: {
  quotes: Quote[];
  nowMs: number;
  onUpdated: (q: Quote) => void;
  actions: DashboardActions;
  companyName: string;
  linkBase: string;
  previewBase: string;
  initialFilter?: Filter;
  /** Demo sandbox: shows the "Pretend a day has passed" toggle. */
  demo?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [simulateOld, setSimulateOld] = useState(false);
  const [showAllDone, setShowAllDone] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const closeToast = useCallback(() => setToast(null), []);
  const offsetMs = demo && simulateOld ? 30 * HOUR_MS : 0;
  const groups = useMemo(() => groupQuotes(quotes, new Date(nowMs), offsetMs), [quotes, nowMs, offsetMs]);

  function updated(q: Quote, message?: string) {
    onUpdated(q);
    if (message) setToast(message);
  }

  const row = (q: Quote) => (
    <QuoteRow
      key={q.id}
      quote={q}
      actions={actions}
      companyName={companyName}
      linkBase={linkBase}
      previewBase={previewBase}
      nowMs={nowMs}
      offsetMs={offsetMs}
      onUpdated={updated}
    />
  );

  const shown = filter === "all" ? QUOTE_GROUPS : QUOTE_GROUPS.filter((g) => g.id === filter);

  return (
    <div>
      <div className="chip-scroller" role="group" aria-label="Show">
        {[{ id: "all" as const, label: "All" }, ...QUOTE_GROUPS].map((g) => {
          const count = g.id === "all" ? quotes.length : groups[g.id].length;
          const active = filter === g.id;
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(g.id)}
              className={`chip shrink-0 whitespace-nowrap ${active ? "border-ink bg-ink text-paper" : "chip-off"}`}
            >
              {g.label}
              <span
                className={`ml-1.5 rounded-pill px-1.5 text-xs tabular-nums ${
                  active ? "bg-paper/20" : g.id === "action" && count > 0 ? "bg-wait-soft font-bold text-wait" : "bg-ink/5"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {demo && (
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" className="h-5 w-5 accent-accent-strong" checked={simulateOld} onChange={(e) => setSimulateOld(e.target.checked)} />
          Pretend a day has passed (see ghosted quotes)
        </label>
      )}

      <div className="mt-4 space-y-6">
        {shown.map((g) => {
          let list = groups[g.id];
          // In "All", skip empty groups other than Needs action, which says "nothing to do" (good news).
          if (filter === "all" && list.length === 0 && g.id !== "action") return null;
          const hidden = g.id === "done" && !showAllDone && filter === "all" ? Math.max(0, list.length - DONE_PREVIEW) : 0;
          if (hidden) list = list.slice(0, DONE_PREVIEW);
          return (
            <section key={g.id} aria-labelledby={`group-${g.id}`}>
              <h2 id={`group-${g.id}`} className="mb-2 flex items-baseline gap-2 font-display text-lg font-extrabold text-ink">
                {g.label}
                <span className="text-sm font-semibold text-ink-soft tabular-nums">{groups[g.id].length}</span>
              </h2>
              {list.length === 0 ? (
                <div className="flex items-center gap-3 rounded-card border border-dashed border-line px-4 py-5 text-sm text-ink-soft">
                  {g.id === "action" ? <CircleCheck size={20} className="shrink-0 text-ok" aria-hidden /> : <Inbox size={20} className="shrink-0" aria-hidden />}
                  {g.empty}
                </div>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{list.map(row)}</ul>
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

      <Toast message={toast} onClose={closeToast} />
    </div>
  );
}

/** The Quotes screen in the real app: server-loaded quotes, kept live as the contractor acts on them. */
export function LiveQuoteBoard({
  initialQuotes,
  initialNowMs,
  ...rest
}: { initialQuotes: Quote[]; initialNowMs: number } & Omit<Parameters<typeof QuoteBoard>[0], "quotes" | "nowMs" | "onUpdated">) {
  const { quotes, nowMs, upsert } = useLiveQuotes(initialQuotes, initialNowMs);
  return <QuoteBoard quotes={quotes} nowMs={nowMs} onUpdated={upsert} {...rest} />;
}
