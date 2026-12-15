import "server-only";

import { getStripe } from "@/lib/stripe";
import { createAdminClient, createUserClient } from "./client";
import { requireUser } from "./auth";

/** Subscriptions that would still bill (or could start billing) if left alone. */
const LIVE_SUBSCRIPTION = new Set(["active", "trialing", "past_due", "unpaid", "incomplete", "paused"]);

/**
 * Permanently deletes the signed-in contractor's account.
 *
 * 1. Cancels any live Stripe subscription immediately, so a deleted account is never billed again.
 *    If Stripe cannot be reached, nothing is deleted and the error is thrown: deleting the account
 *    while a subscription keeps billing would leave no way to cancel it from the app.
 *    The Stripe customer and its invoices are kept: they are billing records we must keep.
 * 2. Deletes the Supabase Auth user. The database cascades this to the profile and every quote
 *    (so customer quote links stop working); analytics events, referral links and prospect records
 *    keep only an anonymous row (their user reference is set to null).
 * 3. Clears the session cookie on this device.
 */
export async function deleteMyAccount(): Promise<void> {
  const user = await requireUser();
  const admin = createAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", user.id)
    .maybeSingle<{ stripe_customer_id: string | null }>();
  if (profileError) throw new Error(`Could not load your account: ${profileError.message}`);

  if (profile?.stripe_customer_id) {
    const stripe = getStripe();
    const subs = await stripe.subscriptions.list({ customer: profile.stripe_customer_id, status: "all", limit: 100 });
    for (const s of subs.data) {
      if (LIVE_SUBSCRIPTION.has(s.status)) {
        await stripe.subscriptions.cancel(s.id, { invoice_now: false, prorate: false });
      }
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new Error(`Could not delete your account: ${error.message}`);

  // The user no longer exists on the server, so only clear this device's session.
  const supabase = await createUserClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}
