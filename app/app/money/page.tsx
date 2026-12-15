import type { Metadata } from "next";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { MoneyView } from "@/components/dashboard/money-view";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { requestNowMs } from "@/lib/request-time";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage() {
  const nowMs = await requestNowMs();
  const [profile, quotes] = await Promise.all([requireProfile(), listMyQuotes()]);
  return (
    <AppPage>
      <PageHeader title="Money" subtitle="Deposits in, balances to collect." />
      <MoneyView quotes={quotes} nowMs={nowMs} companyName={profile.company_name ?? ""} linkBase={`${publicEnv.siteUrl()}/q/`} quotesHref="/app" />
    </AppPage>
  );
}
