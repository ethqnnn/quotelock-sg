/**
 * Page titles, meta descriptions and social-preview tags. Every public page builds its metadata
 * with pageMeta() so the <title>, description, Open Graph (WhatsApp, Facebook) and Twitter tags
 * always agree. The share image comes from app/opengraph-image (inherited by every page).
 */
import type { Metadata } from "next";
import { BRAND_NAME } from "./brand";

/** The landing page's headline and subheading (Phase 5 Part 2), so search and share previews match the page. */
export const SITE_TAGLINE = "Lock the job with a deposit, before the customer goes quiet.";
export const SITE_DESCRIPTION =
  "For aircon and home-service contractors in Singapore. Send your quote on WhatsApp with a PayNow QR. The customer pays a small deposit, the time slot is theirs, and SlotLock tells you who to follow up. 10 jobs free.";

export function pageMeta({
  title,
  description,
  path,
  noindex = false,
}: {
  /** Shown as "<title> | SlotLock SG". Omit for the home page. */
  title?: string;
  description: string;
  /** Canonical path, e.g. "/support". Omit for private or per-customer pages. */
  path?: string;
  noindex?: boolean;
}): Metadata {
  const fullTitle = title ? `${title} | ${BRAND_NAME}` : `${BRAND_NAME}: ${SITE_TAGLINE}`;
  return {
    title: title ?? { absolute: fullTitle },
    description,
    ...(path ? { alternates: { canonical: path } } : {}),
    openGraph: {
      type: "website",
      siteName: BRAND_NAME,
      locale: "en_SG",
      title: fullTitle,
      description,
      ...(path ? { url: path } : {}),
    },
    twitter: { card: "summary_large_image", title: fullTitle, description },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
