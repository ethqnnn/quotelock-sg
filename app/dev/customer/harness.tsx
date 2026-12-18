"use client";

import { CustomerQuoteView } from "@/components/customer/customer-quote-view";
import type { PublicQuoteView } from "@/lib/types";

const fail = async () => ({ ok: false as const, error: "Dev page: nothing is saved." });

export function CustomerHarness({ view, nowMs }: { view: PublicQuoteView; nowMs: number }) {
  return <CustomerQuoteView initialView={view} api={{ act: fail, reslot: fail, sendProof: fail }} invoiceHref="?doc=invoice" landingHref="/" nowMs={nowMs} />;
}
