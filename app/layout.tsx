import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { BRAND_NAME } from "@/lib/brand";
import { pageMeta, SITE_DESCRIPTION, SITE_TAGLINE } from "@/lib/seo";
import { color } from "@/lib/tokens";
import "./globals.css";

// One family for everything (DESIGN-SPEC section 1). Chinese and Tamil fallbacks arrive with Step B.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

const base = pageMeta({ description: SITE_DESCRIPTION });

export const metadata: Metadata = {
  ...base,
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  applicationName: BRAND_NAME,
  title: { default: `${BRAND_NAME}: ${SITE_TAGLINE}`, template: `%s | ${BRAND_NAME}` },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the app's bottom tab bar sit clear of the phone's home indicator (env(safe-area-inset-bottom)).
  viewportFit: "cover",
  themeColor: color.surface,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-SG" className={`${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
