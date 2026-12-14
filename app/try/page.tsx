import type { Metadata } from "next";
import { DemoDashboard } from "@/components/demo/demo-dashboard";
import { parseDemoParams } from "@/lib/prospects";

export const metadata: Metadata = {
  title: "Try the demo (no signup)",
  description: "Try QuoteLock SG with sample jobs. Runs on your phone, no account needed.",
  robots: { index: false, follow: true },
};

/** No-signup demo sandbox. Runs entirely on localStorage: no database reads or writes. */
export default async function TryPage({ searchParams }: PageProps<"/try">) {
  const params = parseDemoParams(await searchParams);
  return <DemoDashboard params={params} />;
}
