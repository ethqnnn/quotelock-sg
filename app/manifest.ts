import type { MetadataRoute } from "next";
import { BRAND_NAME, BRAND_SHORT } from "@/lib/brand";
import { SITE_DESCRIPTION } from "@/lib/seo";
import { color } from "@/lib/tokens";

/** Web app manifest: "Add to Home Screen" opens straight into the contractor's jobs. Icons from scripts/generate-brand-assets.ts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME,
    short_name: BRAND_SHORT,
    description: SITE_DESCRIPTION,
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: color.surface,
    theme_color: color.surface,
    lang: "en-SG",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
