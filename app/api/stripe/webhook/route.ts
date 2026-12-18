import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { sendPaymentFailed } from "@/lib/db/account-emails";
import { syncCustomerSubscription } from "@/lib/db/billing";
import { logEvent } from "@/lib/db/events";
import { creditReferrerIfDue } from "@/lib/db/referrals";
import { serverEnv } from "@/lib/server-env";
import { getStripe } from "@/lib/stripe";

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

function customerIdOf(obj: unknown): string | null {
  const c = (obj as { customer?: string | { id: string } | null }).customer;
  if (!c) return null;
  return typeof c === "string" ? c : c.id;
}

/**
 * Stripe webhook. Verifies the signature, then re-syncs the customer's subscription status.
 * Configure in Stripe: endpoint https://<site>/api/stripe/webhook with the events in HANDLED.
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "missing signature" }, { status: 400 });

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, serverEnv.stripeWebhookSecret());
  } catch (e) {
    console.error("Stripe signature verification failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  if (!HANDLED.has(event.type)) return NextResponse.json({ received: true, ignored: event.type });

  const obj = event.data.object;
  const customerId = customerIdOf(obj);
  if (!customerId) return NextResponse.json({ received: true, note: "no customer" });

  const userIdHint =
    event.type === "checkout.session.completed" ? ((obj as Stripe.Checkout.Session).client_reference_id ?? null) : null;

  try {
    const result = await syncCustomerSubscription(customerId, userIdHint);
    let referral: "credited" | "none" = "none";
    if (result.userId && (result.status === "active" || result.status === "trialing")) {
      await logEvent("upgrade", { userId: result.userId });
    }
    // "Pays" means an active subscription (not a trial). Checked on every sync, not only the first,
    // so a failed credit is retried with Stripe's webhook retry; the credit itself is idempotent.
    if (result.userId && result.status === "active") {
      referral = await creditReferrerIfDue(result.userId);
    }
    // First failed attempt only (Stripe can send its own reminders for retries). Never fails the webhook.
    if (event.type === "invoice.payment_failed" && result.userId) {
      const invoice = obj as Stripe.Invoice;
      if (invoice.id && (invoice.attempt_count ?? 1) <= 1) await sendPaymentFailed(result.userId, invoice.id, invoice.amount_due ?? null);
    }
    return NextResponse.json({ received: true, ...result, referral });
  } catch (e) {
    console.error("Stripe webhook handling failed", e);
    // 500 makes Stripe retry later.
    return NextResponse.json({ error: "sync failed" }, { status: 500 });
  }
}
