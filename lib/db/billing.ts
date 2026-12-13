import "server-only";

import type Stripe from "stripe";
import { mapStripeStatus, pickSubscription } from "@/lib/billing";
import { getStripe, planForPrice } from "@/lib/stripe";
import type { Profile } from "@/lib/types";
import { createAdminClient } from "./client";

/**
 * Billing columns are not writable by contractors (see column grants), so they are updated here
 * with the service role, only from verified server code (checkout route and Stripe webhook).
 */
export async function getOrCreateStripeCustomer(profile: Profile): Promise<string> {
  if (profile.stripe_customer_id) return profile.stripe_customer_id;
  const customer = await getStripe().customers.create({
    email: profile.email ?? undefined,
    name: profile.company_name ?? undefined,
    metadata: { user_id: profile.id, uen: profile.uen ?? "" },
  });
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ stripe_customer_id: customer.id })
    .eq("id", profile.id)
    .is("stripe_customer_id", null);
  if (error) throw new Error(`Could not save Stripe customer: ${error.message}`);
  return customer.id;
}

export interface SyncResult {
  userId: string | null;
  status: string;
  becamePaid: boolean;
}

/**
 * Re-read the customer's subscriptions from Stripe and store the resulting status. Reading the
 * current state (instead of trusting each event's payload) makes the webhook order-independent
 * and safe to retry.
 */
export async function syncCustomerSubscription(customerId: string, userIdHint?: string | null): Promise<SyncResult> {
  const admin = createAdminClient();
  const stripe = getStripe();

  let { data: profile } = await admin
    .from("profiles")
    .select("id, subscription_status, past_due_since, stripe_customer_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();

  if (!profile && userIdHint) {
    const { data } = await admin
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", userIdHint)
      .select("id, subscription_status, past_due_since, stripe_customer_id")
      .maybeSingle();
    profile = data;
  }
  if (!profile) return { userId: null, status: "unknown_customer", becamePaid: false };

  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
  const picked = pickSubscription(
    subs.data.map((s: Stripe.Subscription) => ({
      id: s.id,
      status: s.status,
      created: s.created,
      priceId: s.items.data[0]?.price?.id ?? null,
    })),
  );

  const mapped = mapStripeStatus(picked?.status ?? null, profile.past_due_since, new Date());
  const { error } = await admin
    .from("profiles")
    .update({
      ...mapped,
      stripe_subscription_id: picked?.id ?? null,
      subscription_plan: planForPrice(picked?.priceId) ?? null,
    })
    .eq("id", profile.id);
  if (error) throw new Error(`Could not update subscription: ${error.message}`);

  const wasPaid = profile.subscription_status === "active" || profile.subscription_status === "trialing";
  const isPaid = mapped.subscription_status === "active" || mapped.subscription_status === "trialing";
  return { userId: profile.id, status: mapped.subscription_status, becamePaid: !wasPaid && isPaid };
}
