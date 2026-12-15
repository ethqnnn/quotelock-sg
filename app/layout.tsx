import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { BRAND_NAME } from "@/lib/brand";
import { pageMeta, SITE_DESCRIPTION, SITE_TAGLINE } from "@/lib/seo";
import { color } from "@/lib/tokens";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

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
  themeColor: color.ink,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-SG" className={`${inter.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
