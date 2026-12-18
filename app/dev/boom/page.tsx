import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/dev-pages";

export const dynamic = "force-dynamic";

/** DEV ONLY (404 in production): throws, so the error page can be screenshotted. */
export default function BoomDevPage() {
  if (!devPagesEnabled()) notFound();
  throw new Error("Dev page: deliberate error for screenshots.");
}
