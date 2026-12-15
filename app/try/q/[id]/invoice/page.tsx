import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { DemoInvoicePage } from "@/components/demo/demo-customer";
import { isValidPublicId } from "@/lib/ids";

export const metadata: Metadata = {
  ...pageMeta({ title: "Demo invoice", description: "A sample SlotLock SG invoice. Demo only.", noindex: true }),
  // The document title becomes the default PDF file name when saving.
  title: { absolute: "Demo Invoice - SlotLock SG" },
};

export default async function DemoInvoiceRoute({ params }: PageProps<"/try/q/[id]/invoice">) {
  const { id } = await params;
  if (!isValidPublicId(id)) notFound();
  return <DemoInvoicePage id={id} />;
}
