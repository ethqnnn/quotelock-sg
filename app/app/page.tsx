import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LiveHome } from "@/components/app/live-screens";
import { hasBusinessBasics } from "@/lib/business";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { canCreateQuote, groupFromParam } from "@/lib/pipeline";
import { clampPercent, parsePresets } from "@/lib/presets";
import { requestNowMs } from "@/lib/request-time";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "./actions";

export const metadata: Metadata = { title: "Home" };

const actions = { createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction };

export default async function HomePage({ searchParams }: PageProps<"/app">) {
  // Links in older emails point at /app?tab=...; the grouped list now lives at /app/quotes.
  const tab = groupFromParam((await searchParams).tab);
  if (tab) redirect(`/app/quotes?tab=${tab}`);

  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const quotes = await listMyQuotes();

  return (
    <LiveHome
      initialQuotes={quotes}
      initialNowMs={nowMs}
      actions={actions}
      companyName={profile.company_name ?? ""}
      linkBase={`${publicEnv.siteUrl()}/q/`}
      presets={parsePresets(profile.service_presets)}
      depositPercent={clampPercent(profile.deposit_percent)}
      needsBusiness={!hasBusinessBasics(profile)}
      limitReached={!canCreateQuote(profile, new Date(nowMs))}
    />
  );
}
