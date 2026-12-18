import "server-only";

import Stripe from "stripe";
import { serverEnv } from "./server-env";

let stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripe) stripe = new Stripe(serverEnv.stripeSecretKey());
  return stripe;
}

export type Plan = "monthly" | "annual";

export function priceForPlan(plan: Plan): string {
  return plan === "annual" ? serverEnv.stripePriceAnnual() : serverEnv.stripePriceMonthly();
}

export function planForPrice(priceId: string | null | undefined): Plan | null {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_ANNUAL) return "annual";
  if (priceId === process.env.STRIPE_PRICE_MONTHLY) return "monthly";
  return null;
}
