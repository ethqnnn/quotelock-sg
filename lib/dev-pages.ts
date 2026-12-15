/**
 * Dev-only pages (under /dev) render in development, or in a local production build started with
 * ENABLE_DEV_PAGES=1 (for screenshots). Never set ENABLE_DEV_PAGES in Vercel: they 404 in production.
 */
export function devPagesEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_DEV_PAGES === "1";
}
