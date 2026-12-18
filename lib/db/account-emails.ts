import "server-only";

import { buildPaymentFailedEmail, buildWelcomeEmail } from "@/lib/email-templates";
import { sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "./client";

/** A profile this young counts as a new account (the same window /auth/confirm uses for the language). */
export const NEW_ACCOUNT_MS = 15 * 60 * 1000;

/**
 * The welcome email, once per account: only for an account created in the last 15 minutes, and
 * Resend's idempotency key (per account, 24 hours) stops a double tap or a second sign-in in that
 * window from sending it twice. Never throws.
 */
export async function sendWelcomeIfNew(userId: string, now: Date = new Date()): Promise<void> {
  try {
    const { data } = await createAdminClient().from("profiles").select("email, created_at").eq("id", userId).maybeSingle<{
      email: string | null;
      created_at: string;
    }>();
    if (!data?.email || now.getTime() - new Date(data.created_at).getTime() > NEW_ACCOUNT_MS) return;
    await sendEmail({ to: data.email, ...buildWelcomeEmail({ siteUrl: publicEnv.siteUrl() }), idempotencyKey: `welcome-${userId}` });
  } catch (e) {
    console.error("sendWelcomeIfNew failed", e instanceof Error ? e.message : e);
  }
}

/**
 * "Your payment didn't go through", on the first failed attempt of an invoice only. The key is the
 * invoice, so a webhook Stripe delivers twice sends one email. Never throws.
 */
export async function sendPaymentFailed(userId: string, invoiceId: string, amountCents: number | null): Promise<void> {
  try {
    const { data } = await createAdminClient().from("profiles").select("email").eq("id", userId).maybeSingle<{ email: string | null }>();
    if (!data?.email) return;
    await sendEmail({ to: data.email, ...buildPaymentFailedEmail({ siteUrl: publicEnv.siteUrl(), amountCents }), idempotencyKey: `payfail-${invoiceId}` });
  } catch (e) {
    console.error("sendPaymentFailed failed", e instanceof Error ? e.message : e);
  }
}
