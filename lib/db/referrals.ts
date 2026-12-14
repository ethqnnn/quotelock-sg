import "server-only";

import { getStripe } from "@/lib/stripe";
import type { Profile } from "@/lib/types";
import { getOrCreateStripeCustomer } from "./billing";
import { createAdminClient } from "./client";

/** One free month at the standard monthly price. */
export const REFERRAL_CREDIT_CENTS = 3900;

/**
 * When a referred contractor is on a paid plan, credit their referrer one month (S$39) as a
 * Stripe customer balance credit, which comes off the referrer's next invoice (or their first,
 * if they upgrade later). Called from the Stripe webhook on every paid sync, so it must be
 * idempotent: the `referral_credited` flag is claimed with a compare-and-set first, and the
 * Stripe call carries an idempotency key. If Stripe fails, the claim is released and the error
 * is thrown so the webhook returns 500 and Stripe retries.
 */
export async function creditReferrerIfDue(referredUserId: string): Promise<"credited" | "none"> {
  const admin = createAdminClient();
  const { data: claim, error } = await admin
    .from("profiles")
    .update({ referral_credited: true })
    .eq("id", referredUserId)
    .eq("referral_credited", false)
    .not("referred_by", "is", null)
    .select("referred_by")
    .maybeSingle();
  if (error) throw new Error(`referral claim failed: ${error.message}`);
  if (!claim?.referred_by) return "none";

  try {
    const { data: referrer, error: rErr } = await admin.from("profiles").select("*").eq("id", claim.referred_by).maybeSingle();
    if (rErr) throw new Error(rErr.message);
    if (!referrer) return "none";
    const customer = await getOrCreateStripeCustomer(referrer as Profile);
    await getStripe().customers.createBalanceTransaction(
      customer,
      { amount: -REFERRAL_CREDIT_CENTS, currency: "sgd", description: "QuoteLock SG referral credit: one free month" },
      { idempotencyKey: `referral-credit-${referredUserId}` },
    );
    return "credited";
  } catch (e) {
    await admin.from("profiles").update({ referral_credited: false }).eq("id", referredUserId);
    throw e;
  }
}
