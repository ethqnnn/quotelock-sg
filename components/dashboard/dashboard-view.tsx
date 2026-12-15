"use client";

import { Inbox, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { DashboardActions } from "@/lib/dashboard-types";
import { computeKpis, filterByTab, PIPELINE_TABS, type PipelineTab } from "@/lib/pipeline";
import { HOUR_MS } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { KpiStrip } from "./kpi-strip";
import { QuickQuoteForm } from "./quick-quote-form";
import { QuoteRow } from "./quote-row";
import type { ServicePreset } from "@/lib/presets";

const EMPTY_TEXT: Record<PipelineTab, string> = {
  all: "No jobs yet. Send your first quote above. It takes 10 seconds.",
  ghosted: "No ghosted quotes. Everyone has replied within 24 hours.",
  awaiting: "Nothing to confirm. When a customer taps “I have PayNow'd”, it shows here.",
  locked: "No locked slots yet.",
  unpaid: "No unpaid balances. Nice.",
  completed: "No completed jobs yet.",
};

export function DashboardView({
  initialQuotes,
  actions,
  companyName,
  presets,
  depositPercent,
  needsBusiness,
  linkBase,
  previewBase,
  initialNowMs,
  upgradeHref,
  limitReached: initialLimitReached = false,
  initialTab = "all",
  demo = false,
}: {
  initialQuotes: Quote[];
  actions: DashboardActions;
  companyName: string;
  presets: ServicePreset[];
  depositPercent: number;
  needsBusiness: boolean;
  linkBase: string;
  previewBase: string;
  initialNowMs: number;
  upgradeHref: string;
  limitReached?: boolean;
  initialTab?: PipelineTab;
  /** Demo sandbox: shows the "Simulate older than 24h" toggle. */
  demo?: boolean;
}) {
  const [quotes, setQuotes] = useState<Quote[]>(initialQuotes);
  const [tab, setTab] = useState<PipelineTab>(initialTab);
  const [nowMs, setNowMs] = useState(initialNowMs);
  const [simulateOld, setSimulateOld] = useState(false);
  const [limitReached, setLimitReached] = useState(initialLimitReached);

  // Server-rendered list is the source of truth after navigation/revalidation.
  const [prevInitial, setPrevInitial] = useState(initialQuotes);
  if (prevInitial !== initialQuotes) {
    setPrevInitial(initialQuotes);
    setQuotes(initialQuotes);
  }

  // Keep ages fresh while the dashboard stays open.
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const offsetMs = demo && simulateOld ? 30 * HOUR_MS : 0;
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const kpis = useMemo(() => computeKpis(quotes, now, offsetMs), [quotes, now, offsetMs]);
  const visible = useMemo(() => filterByTab(quotes, tab, now, offsetMs), [quotes, tab, now, offsetMs]);
  const counts = useMemo(
    () => Object.fromEntries(PIPELINE_TABS.map((t) => [t.id, filterByTab(quotes, t.id, now, offsetMs).length])) as Record<PipelineTab, number>,
    [quotes, now, offsetMs],
  );

  function upsert(q: Quote) {
    setQuotes((prev) => {
      const i = prev.findIndex((x) => x.id === q.id);
      if (i === -1) return [q, ...prev];
      const next = prev.slice();
      next[i] = q;
      return next;
    });
  }

  const firstRun = quotes.length === 0 && !demo;
  const form = (
    <QuickQuoteForm
      actions={actions}
      companyName={companyName}
      presets={presets}
      depositPercent={depositPercent}
      needsBusiness={needsBusiness}
      linkBase={linkBase}
      nowMs={nowMs}
      onCreated={upsert}
      onLimitReached={() => setLimitReached(true)}
    />
  );

  // First run: nothing to manage yet, so the quote form is the whole screen.
  if (firstRun && !limitReached) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">Create your first quote</h1>
          <p className="mt-1 text-slate-600">Fill it in, tap Send, and WhatsApp opens with the message ready. Takes about a minute.</p>
        </div>
        {form}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <KpiStrip kpis={kpis} />

      {limitReached && (
        <div className="card border-brand-600/30 bg-brand-50" role="alert">
          <p className="flex items-center gap-2 font-semibold text-brand-900">
            <Sparkles size={18} aria-hidden /> You have used your 10 free jobs
          </p>
          <p className="mt-1 text-sm text-slate-700">
            Upgrade to keep sending quotes. Your existing jobs stay accessible either way.
          </p>
          <Link href={upgradeHref} className="btn btn-primary mt-3 w-full">
            Upgrade from S$39/month
          </Link>
        </div>
      )}

      {form}

      <section aria-labelledby="pipeline-title" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="pipeline-title" className="text-lg font-bold">
            Pipeline
          </h2>
          {demo && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={simulateOld} onChange={(e) => setSimulateOld(e.target.checked)} />
              Simulate older than 24h
            </label>
          )}
        </div>
        <div className="-mx-4 overflow-x-auto px-4" role="tablist" aria-label="Pipeline filters">
          <div className="flex w-max gap-2">
            {PIPELINE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`chip whitespace-nowrap ${tab === t.id ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {t.label}
                <span className={`ml-1.5 rounded-full px-1.5 text-xs ${tab === t.id ? "bg-white/20" : "bg-slate-100"}`}>{counts[t.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="card flex flex-col items-center py-8 text-center text-slate-500">
            <Inbox size={32} aria-hidden />
            <p className="mt-2 max-w-xs text-sm">{EMPTY_TEXT[tab]}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visible.map((q) => (
              <QuoteRow
                key={q.id}
                quote={q}
                actions={actions}
                companyName={companyName}
                linkBase={linkBase}
                previewBase={previewBase}
                nowMs={nowMs}
                offsetMs={offsetMs}
                onUpdated={upsert}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
