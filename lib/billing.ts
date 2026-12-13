/**
 * Subscription status rules. Pure, so they are unit tested; the webhook applies them.
 *
 * Failed payments: Stripe moves the subscription to past_due. We record when that started and keep
 * full access for a 7-day grace period (see hasPaidAccess in lib/pipeline.ts), showing a banner.
 */

import { HOUR_MS } from "./time";
import type { SubscriptionStatus } from "./types";

export const GRACE_DAYS = 7;

export interface StripeSubLike {
  id: string;
  status: string;
  created: number;
  priceId: string | null;
}

/** Of a customer's subscriptions, the one that decides their access: live ones first, then newest. */
export function pickSubscription<T extends StripeSubLike>(subs: T[]): T | null {
  const rank = (s: string) => (s === "active" || s === "trialing" ? 0 : s === "past_due" || s === "unpaid" ? 1 : 2);
  return [...subs].sort((a, b) => rank(a.status) - rank(b.status) || b.created - a.created)[0] ?? null;
}

export function mapStripeStatus(
  stripeStatus: string | null,
  previousPastDueSince: string | null,
  now: Date,
): { subscription_status: SubscriptionStatus; past_due_since: string | null } {
  switch (stripeStatus) {
    case "active":
      return { subscription_status: "active", past_due_since: null };
    case "trialing":
      return { subscription_status: "trialing", past_due_since: null };
    case "past_due":
    case "unpaid":
      return { subscription_status: "past_due", past_due_since: previousPastDueSince ?? now.toISOString() };
    case "canceled":
    case "incomplete_expired":
    case "paused":
      return { subscription_status: "canceled", past_due_since: null };
    default:
      // No subscription, or "incomplete" (first payment not completed yet): free plan rules apply.
      return { subscription_status: "free", past_due_since: null };
  }
}

/** Whole days of grace left (0 when expired). */
export function graceDaysLeft(pastDueSince: string | null, now: Date = new Date()): number {
  if (!pastDueSince) return GRACE_DAYS;
  const elapsed = now.getTime() - new Date(pastDueSince).getTime();
  return Math.max(0, Math.ceil((GRACE_DAYS * 24 * HOUR_MS - elapsed) / (24 * HOUR_MS)));
}
