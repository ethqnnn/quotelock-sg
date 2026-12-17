import type { Metadata } from "next";
import { NewQuoteFlow } from "@/components/app/new-quote-flow";
import { hasBusinessBasics } from "@/lib/business";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { canCreateQuote } from "@/lib/pipeline";
import { clampPercent, parsePresets } from "@/lib/presets";
import { requestNowMs } from "@/lib/request-time";
import { parseSlotKey } from "@/lib/slots";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "../actions";

export const metadata: Metadata = { title: "New quote" };

export default async function NewQuotePage({ searchParams }: PageProps<"/app/new">) {
  const sp = await searchParams;
  const nowMs = await requestNowMs();
  const [profile, quotes] = await Promise.all([requireProfile(), listMyQuotes()]);

  return (
    <NewQuoteFlow
      // A fresh flow for each slot tapped on the Home board.
      key={typeof sp.slot === "string" ? sp.slot : "none"}
      quotes={quotes}
      nowMs={nowMs}
      upgradeHref="/app/upgrade"
      draftOptions={{
        actions: { createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction },
        companyName: profile.company_name ?? "",
        presets: parsePresets(profile.service_presets),
        depositPercent: clampPercent(profile.deposit_percent),
        needsBusiness: !hasBusinessBasics(profile),
        limitReached: !canCreateQuote(profile, new Date(nowMs)),
        linkBase: `${publicEnv.siteUrl()}/q/`,
        initialSlot: parseSlotKey(sp.slot),
      }}
    />
  );
}
