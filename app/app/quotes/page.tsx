import type { Metadata } from "next";
import { LiveQuotes } from "@/components/app/live-screens";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { groupFromParam } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "../actions";

export const metadata: Metadata = { title: "Quotes" };

const actions = { createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction };

export default async function QuotesPage({ searchParams }: PageProps<"/app/quotes">) {
  const sp = await searchParams;
  const nowMs = await requestNowMs();
  const [profile, quotes] = await Promise.all([requireProfile(), listMyQuotes()]);
  return (
    <LiveQuotes
      initialQuotes={quotes}
      initialNowMs={nowMs}
      actions={actions}
      companyName={profile.company_name ?? ""}
      linkBase={`${publicEnv.siteUrl()}/q/`}
      initialFilter={groupFromParam(sp.tab) ?? "all"}
    />
  );
}
