import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { hasBusinessBasics } from "@/lib/business";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { requestNowMs } from "@/lib/request-time";
import { canCreateQuote, FREE_JOB_LIMIT, hasPaidAccess, PIPELINE_TABS } from "@/lib/pipeline";
import { clampPercent, parsePresets } from "@/lib/presets";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "./actions";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const tab = PIPELINE_TABS.find((t) => t.id === sp.tab)?.id ?? "all";
  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const quotes = await listMyQuotes();
  const paid = hasPaidAccess(profile);
  const freeLeft = Math.max(0, FREE_JOB_LIMIT - profile.free_jobs_used);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        {quotes.length > 0 && <h1 className="text-xl font-bold">{profile.company_name ?? "Your jobs"}</h1>}
        {!paid && (
          <p className="text-sm text-slate-600">
            {freeLeft} of {FREE_JOB_LIMIT} free jobs left ·{" "}
            <a href="/app/upgrade" className="font-semibold text-brand-700 underline">
              Upgrade
            </a>
          </p>
        )}
      </div>
      <DashboardView
        initialQuotes={quotes}
        actions={{ createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction }}
        companyName={profile.company_name ?? ""}
        presets={parsePresets(profile.service_presets)}
        depositPercent={clampPercent(profile.deposit_percent)}
        needsBusiness={!hasBusinessBasics(profile)}
        linkBase={`${publicEnv.siteUrl()}/q/`}
        previewBase="/q/"
        initialNowMs={nowMs}
        upgradeHref="/app/upgrade"
        limitReached={!canCreateQuote(profile)}
        initialTab={tab}
      />
    </>
  );
}
