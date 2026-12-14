import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoCustomerPage } from "@/components/demo/demo-customer";
import { isValidPublicId } from "@/lib/ids";

export const metadata: Metadata = { title: "Demo quote", robots: { index: false, follow: false } };

export default async function DemoQuotePage({ params }: PageProps<"/try/q/[id]">) {
  const { id } = await params;
  if (!isValidPublicId(id)) notFound();
  return <DemoCustomerPage id={id} />;
}
