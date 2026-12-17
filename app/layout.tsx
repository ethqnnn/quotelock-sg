import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Noto_Sans_SC, Noto_Sans_Tamil } from "next/font/google";
import { BRAND_NAME } from "@/lib/brand";
import { pageMeta, SITE_DESCRIPTION, SITE_TAGLINE } from "@/lib/seo";
import { color } from "@/lib/tokens";
import "./globals.css";

// One family for everything (DESIGN-SPEC section 1), with Chinese and Tamil fallbacks (section 6).
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

// Not preloaded: the browser only fetches these when Chinese or Tamil text is on the page (the font
// files are split by unicode range), so English pages load exactly as before.
const notoSc = Noto_Sans_SC({ weight: ["400", "700"], variable: "--font-noto-sc", display: "swap", preload: false });
const notoTamil = Noto_Sans_Tamil({ subsets: ["tamil"], weight: ["400", "700"], variable: "--font-noto-tamil", display: "swap", preload: false });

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
    <html lang="en-SG" className={`${atkinson.variable} ${notoSc.variable} ${notoTamil.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
