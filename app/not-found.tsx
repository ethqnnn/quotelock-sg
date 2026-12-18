import type { Metadata } from "next";
import { StatusScreen } from "@/components/ui/status-screen";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Page not found", description: "This page does not exist.", noindex: true });

export default function NotFound() {
  return <StatusScreen kind="notFound" />;
}
