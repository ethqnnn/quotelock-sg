import type { Metadata } from "next";
import { LiveQuotes } from "@/components/app/live-screens";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { groupFromParam } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";
import { APP_ACTIONS } from "../app-actions";

export const metadata: Metadata = { title: "Quotes" };

const actions = APP_ACTIONS;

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
