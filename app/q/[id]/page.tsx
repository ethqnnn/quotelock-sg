import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CustomerQuoteView } from "@/components/customer/customer-quote-view";
import { getPublicQuoteView } from "@/lib/db/public-quotes";
import { dict } from "@/lib/i18n";
import { POWERED_BY_HREF } from "@/lib/links";
import { requestNowMs } from "@/lib/request-time";
import { customerProofAction, customerQuoteAction, customerReslotAction } from "./actions";

const load = cache((id: string) => getPublicQuoteView(id));

export async function generateMetadata({ params }: PageProps<"/q/[id]">): Promise<Metadata> {
  const { id } = await params;
  const view = await load(id);
  if (!view) return pageMeta({ title: "Quote not found", description: "This quote link is not valid.", noindex: true });
  // Shown in the WhatsApp link preview, in the quote's language: business name only, never the
  // customer's details.
  const c = dict(view.quote.customer_language).customer;
  return pageMeta({ title: c.metaTitle(view.merchant.company_name), description: c.metaDescription, noindex: true });
}

export default async function CustomerQuotePage({ params }: PageProps<"/q/[id]">) {
  const nowMs = await requestNowMs();
  const { id } = await params;
  const view = await load(id);
  if (!view) notFound();

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pt-5 pb-6 lg:pt-10">
      <CustomerQuoteView
        initialView={view}
        api={{ act: customerQuoteAction, reslot: customerReslotAction, sendProof: customerProofAction }}
        invoiceHref={`/q/${id}/invoice`}
        calendarHref={`/q/${id}/calendar`}
        landingHref={POWERED_BY_HREF}
        nowMs={nowMs}
      />
    </main>
  );
}
