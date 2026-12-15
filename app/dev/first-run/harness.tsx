"use client";

import { useMemo, useRef } from "react";
import { AppPage, AppShell, PageHeader } from "@/components/app/app-shell";
import { QuoteComposer } from "@/components/dashboard/quote-composer";
import { validateBusinessBasics } from "@/lib/business";
import type { DashboardActions } from "@/lib/dashboard-types";
import { DEFAULT_DEPOSIT_PERCENT, DEFAULT_PRESETS } from "@/lib/presets";

/** Fake actions: the first send asks for business details, then succeeds without saving anything. */
export function FirstRunHarness() {
  const hasBusiness = useRef(false);
  const actions = useMemo<DashboardActions>(
    () => ({
      createQuote: async () => (hasBusiness.current ? { ok: false, message: "Dev harness: quotes are not saved." } : { ok: false, needsBusiness: true }),
      ownerAction: async () => ({ ok: false, error: "Dev harness" }),
      recordChase: async () => {},
      // Same validation as the real saveBusinessAction.
      saveBusiness: async (input) => {
        const v = validateBusinessBasics(input as unknown as Record<string, unknown>);
        if (!v.ok) return { ok: false, errors: v.errors };
        hasBusiness.current = true;
        return { ok: true };
      },
    }),
    [],
  );
  return (
    <AppShell>
      <AppPage wide>
        <PageHeader title="Create your first quote" subtitle="Fill it in, tap Send, and WhatsApp opens with the message ready. About a minute." />
        <QuoteComposer
          actions={actions}
          companyName=""
          presets={[...DEFAULT_PRESETS]}
          depositPercent={DEFAULT_DEPOSIT_PERCENT}
          needsBusiness
          linkBase="http://localhost:3000/q/"
          nowMs={Date.UTC(2026, 11, 15, 1)}
          upgradeHref="/app/upgrade"
          quotesHref="/app"
        />
      </AppPage>
    </AppShell>
  );
}
