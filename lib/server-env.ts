import "server-only";

/**
 * Server-only environment values: secrets and server settings. "server-only" makes the build fail
 * if any file the browser loads imports this, so none of these can reach a page bundle.
 */

import { BRAND_NAME, SUPPORT_EMAIL } from "./brand";

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example and README.md.`);
  return value;
}

export const serverEnv = {
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  stripeSecretKey: () => required("STRIPE_SECRET_KEY", process.env.STRIPE_SECRET_KEY),
  stripeWebhookSecret: () => required("STRIPE_WEBHOOK_SECRET", process.env.STRIPE_WEBHOOK_SECRET),
  stripePriceMonthly: () => required("STRIPE_PRICE_MONTHLY", process.env.STRIPE_PRICE_MONTHLY),
  stripePriceAnnual: () => required("STRIPE_PRICE_ANNUAL", process.env.STRIPE_PRICE_ANNUAL),
  stripeFounderCoupon: () => process.env.STRIPE_FOUNDER_COUPON_ID || null,
  stripeFounderPromoCode: () => process.env.STRIPE_FOUNDER_PROMO_CODE || null,
  resendApiKey: () => required("RESEND_API_KEY", process.env.RESEND_API_KEY),
  emailFrom: () => process.env.EMAIL_FROM || `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
  cronSecret: () => required("CRON_SECRET", process.env.CRON_SECRET),
  adminEmail: () => (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  dataGovApiKey: () => process.env.DATA_GOV_SG_API_KEY || null,
  /** Key for the identity ledger's one-way codes (Phase 9). Never change it once in use. */
  identityHashSecret: () => required("IDENTITY_HASH_SECRET", process.env.IDENTITY_HASH_SECRET),
};
