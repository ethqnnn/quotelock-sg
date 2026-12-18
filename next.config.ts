import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: almost every page is per-user or per-quote and must be
  // fresh on every request. See README "Decisions".
  poweredByHeader: false,
  experimental: {
    // Payment screenshots (Step D): the page shrinks them first, so most are well under 1 MB; the
    // server accepts up to 5 MB plus the form overhead, then re-encodes. Vercel caps bodies at 4.5 MB.
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // Customer quote pages are private by link: keep them out of search engines.
        source: "/q/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
