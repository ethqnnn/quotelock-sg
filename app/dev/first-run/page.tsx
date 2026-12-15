import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/dev-pages";
import { FirstRunHarness } from "./harness";

// Checked on every request, so the ENABLE_DEV_PAGES switch works at runtime.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev: first run", robots: { index: false, follow: false } };

/**
 * DEV ONLY (404 in production; see lib/dev-pages.ts): the real first-run dashboard and business sheet with fake actions,
 * so the signed-in first-run screens can be screenshotted without creating accounts on a real project.
 */
export default function FirstRunDevPage() {
  if (!devPagesEnabled()) notFound();
  return <FirstRunHarness />;
}
