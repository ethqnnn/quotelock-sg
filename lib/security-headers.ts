/**
 * Security headers for every response (Phase 7). Imported by next.config.ts and tested in
 * tests/phase-7.test.ts.
 *
 * The Content-Security-Policy is deliberately basic: it restricts framing, plugins, <base> and where
 * forms may submit to, and leaves script and style sources open. A strict script policy needs a
 * per-request nonce from the proxy on every page; that is on the "can wait" list.
 */

/** Where forms may go. The upgrade and billing forms POST to us, then redirect to Stripe. */
export const FORM_TARGETS = ["'self'", "https://checkout.stripe.com", "https://billing.stripe.com"] as const;

export const CONTENT_SECURITY_POLICY = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action ${FORM_TARGETS.join(" ")}`,
  "upgrade-insecure-requests",
].join("; ");

/** Turn off powerful features no page uses. File inputs (payment screenshots) still work. */
export const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
].join(", ");

export const SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // Two years, this host only: subdomains (such as the email sending domain) are not forced to HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
];
