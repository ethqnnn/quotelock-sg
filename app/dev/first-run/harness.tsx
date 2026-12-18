"use client";

import { useMemo, useRef } from "react";
import { AppShell } from "@/components/app/app-shell";
import { NewQuoteFlow } from "@/components/app/new-quote-flow";
import { RoutesProvider } from "@/components/app/routes";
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
      savePresets: async (presets) => ({ ok: true, presets }),
      markReminded: async () => ({ ok: false, error: "Dev harness" }),
    }),
    [],
  );
  // Navigation stays on this page: the harness has no signed-in app behind it.
  const routes = useMemo(() => ({ href: () => "/dev/first-run", go: () => undefined }), []);
  return (
    <RoutesProvider routes={routes}>
      <AppShell businessName="" demo={{ view: "new", signupHref: "/login" }}>
        <NewQuoteFlow
          quotes={[]}
          nowMs={Date.UTC(2026, 11, 15, 1)}
          upgradeHref="/app/upgrade"
          draftOptions={{
            actions,
            companyName: "",
            presets: [...DEFAULT_PRESETS],
            depositPercent: DEFAULT_DEPOSIT_PERCENT,
            needsBusiness: true,
            linkBase: "http://localhost:3000/q/",
          }}
        />
      </AppShell>
    </RoutesProvider>
  );
}
