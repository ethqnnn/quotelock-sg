import "server-only";

import { getStripe } from "@/lib/stripe";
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
