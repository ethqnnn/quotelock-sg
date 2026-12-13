import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "QuoteLock SG: lock aircon jobs with a PayNow deposit",
    template: "%s | QuoteLock SG",
  },
  description:
    "Send a quote on WhatsApp in 10 seconds. Homeowners pay a PayNow deposit to lock the slot. Chase ghosted quotes and unpaid balances in one tap.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1d5fd6",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-SG" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
