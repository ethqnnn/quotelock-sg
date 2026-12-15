import type { Metadata } from "next";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { QuoteComposer } from "@/components/dashboard/quote-composer";
import { hasBusinessBasics } from "@/lib/business";
import { requireProfile } from "@/lib/db/auth";
import { publicEnv } from "@/lib/env";
import { canCreateQuote, FREE_JOB_LIMIT, hasPaidAccess } from "@/lib/pipeline";
import { clampPercent, parsePresets } from "@/lib/presets";
import { requestNowMs } from "@/lib/request-time";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "../actions";

export const metadata: Metadata = { title: "New quote" };

export default async function NewQuotePage() {
  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const now = new Date(nowMs);
  const freeLeft = Math.max(0, FREE_JOB_LIMIT - profile.free_jobs_used);

  return (
    <AppPage wide>
      <PageHeader
        title="New quote"
        subtitle={hasPaidAccess(profile, now) ? undefined : `${freeLeft} of ${FREE_JOB_LIMIT} free jobs left`}
      />
      <QuoteComposer
        actions={{ createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction }}
        companyName={profile.company_name ?? ""}
        presets={parsePresets(profile.service_presets)}
        depositPercent={clampPercent(profile.deposit_percent)}
        needsBusiness={!hasBusinessBasics(profile)}
        linkBase={`${publicEnv.siteUrl()}/q/`}
        nowMs={nowMs}
        limitReached={!canCreateQuote(profile, now)}
        upgradeHref="/app/upgrade"
        quotesHref="/app"
      />
    </AppPage>
  );
}
