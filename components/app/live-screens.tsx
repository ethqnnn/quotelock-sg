"use client";

import type { DashboardActions } from "@/lib/dashboard-types";
import type { QuoteGroup } from "@/lib/pipeline";
import type { ServicePreset } from "@/lib/presets";
import type { Quote } from "@/lib/types";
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
export function LiveQuotes({ initialFilter, ...p }: LiveProps & { initialFilter: QuoteGroup | "all" }) {
  const { quotes, nowMs, upsert } = useLiveQuotes(p.initialQuotes, p.initialNowMs);
  return (
    <QuotesView
      quotes={quotes}
      ctx={{ actions: p.actions, companyName: p.companyName, linkBase: p.linkBase, previewBase: "/q/", nowMs }}
      onUpdated={upsert}
      initialFilter={initialFilter}
    />
  );
}
