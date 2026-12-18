import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { devPagesEnabled } from "@/lib/dev-pages";
import { isLang } from "@/lib/i18n";
import { CustomerHarness } from "./harness";
import { sampleView, type SampleState } from "./sample";

// Checked on every request, so the ENABLE_DEV_PAGES switch works at runtime.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev: customer page", robots: { index: false, follow: false } };

const STATES: SampleState[] = ["pending", "locked", "completed", "balance"];

/**
 * DEV ONLY (404 in production; see lib/dev-pages.ts): the real customer page on a sample quote, so each
 * state can be screenshotted without a database. ?s= pending | locked | completed | balance,
 * ?pay= mobile | uen, ?lang= en | zh | ms | ta, ?w= warranty days, ?gst=1, ?doc=invoice for the invoice.
 */
export default async function CustomerDevPage({ searchParams }: PageProps<"/dev/customer">) {
  if (!devPagesEnabled()) notFound();
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const state = (STATES as string[]).includes(str(sp.s)) ? (str(sp.s) as SampleState) : "pending";
  const lang = isLang(str(sp.lang)) ? str(sp.lang) : "en";
  const w = /^\d{1,4}$/.test(str(sp.w)) ? Number(str(sp.w)) : 90;
  const nowMs = Date.parse("2026-12-18T04:00:00Z");
  const view = sampleView({ state, pay: str(sp.pay) === "uen" ? "uen" : "mobile", lang: lang as never, warrantyDays: w, gst: str(sp.gst) === "1", nowMs });
  if (str(sp.doc) === "invoice") {
    return (
      <main className="flex-1 bg-mist py-4 print:bg-white print:py-0">
        <InvoiceDocument view={view} nowMs={nowMs} />
      </main>
    );
  }
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pt-5 pb-6 lg:pt-10">
      <CustomerHarness view={view} nowMs={nowMs} />
    </main>
  );
}
