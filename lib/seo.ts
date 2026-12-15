/**
 * Page titles, meta descriptions and social-preview tags. Every public page builds its metadata
 * with pageMeta() so the <title>, description, Open Graph (WhatsApp, Facebook) and Twitter tags
 * always agree. The share image comes from app/opengraph-image (inherited by every page).
 */
import type { Metadata } from "next";
import { BRAND_NAME } from "./brand";

export const SITE_TAGLINE = "Quote on WhatsApp. Get the deposit. Lock the slot.";
export const SITE_DESCRIPTION =
  "Send a quote on WhatsApp in 60 seconds. Your customer pays a PayNow deposit straight to you to lock the slot. Chase ghosted quotes and unpaid balances in one tap. 10 jobs free.";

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
