"use client";

import { useMemo, useRef } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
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
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">
      <DashboardView
        initialQuotes={[]}
        actions={actions}
        companyName=""
        presets={[...DEFAULT_PRESETS]}
        depositPercent={DEFAULT_DEPOSIT_PERCENT}
        needsBusiness
        linkBase="http://localhost:3000/q/"
        previewBase="/q/"
        initialNowMs={Date.UTC(2026, 11, 15, 1)}
        upgradeHref="/app/upgrade"
      />
    </main>
  );
}
