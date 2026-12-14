import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoInvoicePage } from "@/components/demo/demo-customer";
import { isValidPublicId } from "@/lib/ids";

export const metadata: Metadata = { title: { absolute: "Demo Invoice - QuoteLock SG" }, robots: { index: false, follow: false } };

export default async function DemoInvoiceRoute({ params }: PageProps<"/try/q/[id]/invoice">) {
  const { id } = await params;
  if (!isValidPublicId(id)) notFound();
  return <DemoInvoicePage id={id} />;
}
