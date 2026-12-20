import type { Metadata } from "next";
import { LiveQuotes } from "@/components/app/live-screens";
import { requireProfile } from "@/lib/db/auth";
import { loadMyWorkingSet } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { groupFromParam } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";
import { APP_ACTIONS } from "../app-actions";

export const metadata: Metadata = { title: "Quotes" };

const actions = APP_ACTIONS;

export default async function QuotesPage({ searchParams }: PageProps<"/app/quotes">) {
  const sp = await searchParams;
  const nowMs = await requestNowMs();
  const [profile, jobs] = await Promise.all([requireProfile(), loadMyWorkingSet({ repeat: true, now: new Date(nowMs) })]);
  return (
    <LiveQuotes
      initialQuotes={jobs.quotes}
      doneTotal={jobs.doneTotal}
      olderCursor={jobs.olderCursor}
      initialNowMs={nowMs}
      actions={actions}
      companyName={profile.company_name ?? ""}
      linkBase={`${publicEnv.siteUrl()}/q/`}
      initialFilter={groupFromParam(sp.tab) ?? "all"}
    />
  );
}
