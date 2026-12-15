import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { DemoDashboard } from "@/components/demo/demo-dashboard";
import { parseDemoParams } from "@/lib/prospects";

export const metadata: Metadata = {
  ...pageMeta({
    title: "Try the demo, no signup",
    description: "See SlotLock SG with sample aircon jobs: send a quote, lock a slot with a PayNow deposit, chase a ghosted quote. Runs on your phone, no account needed.",
    path: "/try",
  }),
  robots: { index: false, follow: true },
};

/** No-signup demo sandbox. Runs entirely on localStorage: no database reads or writes. */
export default async function TryPage({ searchParams }: PageProps<"/try">) {
  const params = parseDemoParams(await searchParams);
  return <DemoDashboard params={params} />;
}
