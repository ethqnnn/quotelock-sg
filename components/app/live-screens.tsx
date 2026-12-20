"use client";

import type { DashboardActions } from "@/lib/dashboard-types";
import type { QuoteGroup } from "@/lib/pipeline";
import type { ServicePreset } from "@/lib/presets";
import { useState } from "react";
import type { Quote } from "@/lib/types";
import type { JobsCursor } from "@/lib/working-set";
import { HomeView } from "./home-view";
import { useLiveQuotes } from "./live-quotes";
import { QuotesView } from "./quotes-view";

interface LiveProps {
  initialQuotes: Quote[];
  initialNowMs: number;
  actions: DashboardActions;
  companyName: string;
  linkBase: string;
}

/** Home in the real app: server-loaded quotes, kept live as the contractor acts on them. */
export function LiveHome({
  presets,
  depositPercent,
  needsBusiness,
  limitReached,
  ...p
}: LiveProps & { presets: ServicePreset[]; depositPercent: number; needsBusiness: boolean; limitReached: boolean }) {
  const { quotes, nowMs, upsert } = useLiveQuotes(p.initialQuotes, p.initialNowMs);
  return (
    <HomeView
      quotes={quotes}
      ctx={{ actions: p.actions, companyName: p.companyName, linkBase: p.linkBase, previewBase: "/q/", nowMs }}
      onUpdated={upsert}
      upgradeHref="/app/upgrade"
      draftOptions={{
        actions: p.actions,
        companyName: p.companyName,
        presets,
        depositPercent,
        needsBusiness,
        limitReached,
        linkBase: p.linkBase,
        onCreated: upsert,
      }}
    />
  );
}

/** The full quote list in the real app. */
export function LiveQuotes({
  initialFilter,
  doneTotal,
  olderCursor,
  ...p
}: LiveProps & { initialFilter: QuoteGroup | "all"; doneTotal: number; olderCursor: JobsCursor | null }) {
  const { quotes, nowMs, upsert, addMany } = useLiveQuotes(p.initialQuotes, p.initialNowMs);
  const [cursor, setCursor] = useState(olderCursor);
  const [prevCursor, setPrevCursor] = useState(olderCursor);
  if (prevCursor !== olderCursor) {
    setPrevCursor(olderCursor);
    setCursor(olderCursor);
  }
  const loadOlder = p.actions.loadOlderJobs;

  async function onLoadOlder(): Promise<boolean> {
    if (!cursor || !loadOlder) return true;
    try {
      const res = await loadOlder(cursor);
      if (!res.ok) return false;
      addMany(res.quotes);
      setCursor(res.olderCursor);
      return true;
    } catch {
      return false;
    }
  }

  return (
    <QuotesView
      quotes={quotes}
      ctx={{ actions: p.actions, companyName: p.companyName, linkBase: p.linkBase, previewBase: "/q/", nowMs }}
      onUpdated={upsert}
      initialFilter={initialFilter}
      doneTotal={doneTotal}
      onLoadOlder={cursor && loadOlder ? onLoadOlder : undefined}
    />
  );
}
