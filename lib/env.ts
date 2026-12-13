/**
 * Environment access. Public values are inlined at build time; server values are read lazily so
 * the build succeeds without secrets and a missing key fails loudly at the call site instead.
 */

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example and README.md.`);
  return value;
}

export const publicEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  /** Canonical site URL with no trailing slash, e.g. https://quotelock.sg */
  siteUrl: () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, ""),
};

export const serverEnv = {
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  stripeSecretKey: () => required("STRIPE_SECRET_KEY", process.env.STRIPE_SECRET_KEY),
  stripeWebhookSecret: () => required("STRIPE_WEBHOOK_SECRET", process.env.STRIPE_WEBHOOK_SECRET),
  stripePriceMonthly: () => required("STRIPE_PRICE_MONTHLY", process.env.STRIPE_PRICE_MONTHLY),
  stripePriceAnnual: () => required("STRIPE_PRICE_ANNUAL", process.env.STRIPE_PRICE_ANNUAL),
  stripeFounderCoupon: () => process.env.STRIPE_FOUNDER_COUPON_ID || null,
  stripeFounderPromoCode: () => process.env.STRIPE_FOUNDER_PROMO_CODE || null,
  stripeReferralCoupon: () => process.env.STRIPE_REFERRAL_COUPON_ID || null,
  resendApiKey: () => required("RESEND_API_KEY", process.env.RESEND_API_KEY),
  emailFrom: () => process.env.EMAIL_FROM || "QuoteLock SG <hello@quotelock.sg>",
  cronSecret: () => required("CRON_SECRET", process.env.CRON_SECRET),
  adminEmail: () => (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  dataGovApiKey: () => process.env.DATA_GOV_SG_API_KEY || null,
};
