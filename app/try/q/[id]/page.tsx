import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { DemoCustomerPage } from "@/components/demo/demo-customer";
import { isValidPublicId } from "@/lib/ids";

export const metadata: Metadata = pageMeta({
  title: "Demo quote",
  description: "A sample SlotLock SG quote page, as your customer would see it. Demo only: do not pay.",
  noindex: true,
});

export default async function DemoQuotePage({ params }: PageProps<"/try/q/[id]">) {
  const { id } = await params;
  if (!isValidPublicId(id)) notFound();
  return <DemoCustomerPage id={id} />;
}
