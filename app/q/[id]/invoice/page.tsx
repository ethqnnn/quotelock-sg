import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { PrintButton } from "@/components/invoice/print-button";
import { getPublicQuoteView } from "@/lib/db/public-quotes";
import { requestNowMs } from "@/lib/request-time";

const load = cache((id: string) => getPublicQuoteView(id));

export async function generateMetadata({ params }: PageProps<"/q/[id]/invoice">): Promise<Metadata> {
  const { id } = await params;
  const view = await load(id);
  if (!view) return pageMeta({ title: "Invoice not found", description: "This invoice link is not valid.", noindex: true });
  const kind = view.merchant.gst_registered && view.merchant.gst_reg_no ? "Tax Invoice" : "Invoice";
  // The document title becomes the default PDF file name when saving.
  return {
    ...pageMeta({ title: kind, description: `${kind} from ${view.merchant.company_name}.`, noindex: true }),
    title: { absolute: `${kind} ${view.quote.invoice_number ?? ""} - ${view.merchant.company_name}` },
  };
}

export default async function InvoicePage({ params }: PageProps<"/q/[id]/invoice">) {
  const nowMs = await requestNowMs();
  const { id } = await params;
  const view = await load(id);
  if (!view) notFound();

  return (
    <main className="flex-1 bg-slate-100 py-4 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4">
        <Link href={`/q/${id}`} className="btn btn-ghost">
          Back to quote
        </Link>
        <PrintButton />
      </div>
      <InvoiceDocument view={view} nowMs={nowMs} />
    </main>
  );
}
