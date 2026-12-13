import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CustomerQuoteView } from "@/components/customer/customer-quote-view";
import { getPublicQuoteView } from "@/lib/db/public-quotes";
import { POWERED_BY_HREF } from "@/lib/links";
import { requestNowMs } from "@/lib/request-time";
import { customerQuoteAction } from "./actions";

const load = cache((id: string) => getPublicQuoteView(id));

export async function generateMetadata({ params }: PageProps<"/q/[id]">): Promise<Metadata> {
  const { id } = await params;
  const view = await load(id);
  return {
    title: view ? `Quote from ${view.merchant.company_name}` : "Quote not found",
    robots: { index: false, follow: false },
  };
}

export default async function CustomerQuotePage({ params }: PageProps<"/q/[id]">) {
  const nowMs = await requestNowMs();
  const { id } = await params;
  const view = await load(id);
  if (!view) notFound();

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
      <CustomerQuoteView
        initialView={view}
        onAction={customerQuoteAction}
        invoiceHref={`/q/${id}/invoice`}
        landingHref={POWERED_BY_HREF}
        nowMs={nowMs}
      />
    </main>
  );
}
