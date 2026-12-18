import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/dev-pages";
import { SettingsHarness } from "./harness";

// Checked on every request, so the ENABLE_DEV_PAGES switch works at runtime.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev: settings", robots: { index: false, follow: false } };

/**
 * DEV ONLY (404 in production; see lib/dev-pages.ts): the real settings form on a sample profile, so
 * the quote settings can be screenshotted without signing in. Saving does nothing here. ?w= sets the
 * warranty days (e.g. 0 or 365), ?d= the deposit percent.
 */
export default async function SettingsDevPage({ searchParams }: PageProps<"/dev/settings">) {
  if (!devPagesEnabled()) notFound();
  const sp = await searchParams;
  const num = (v: unknown, fallback: number) => (typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : fallback);
  return <SettingsHarness warrantyDays={num(sp.w, 90)} depositPercent={num(sp.d, 30)} />;
}
