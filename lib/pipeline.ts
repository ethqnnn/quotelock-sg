/**
 * Dashboard maths: pipeline tabs, ghosting age and KPIs. Pure functions, shared by the real
 * dashboard and the demo sandbox.
 */

import { balanceCents, sumCents } from "./money";
import { HOUR_MS } from "./time";
import type { Quote } from "./types";

export type PipelineTab = "all" | "ghosted" | "awaiting" | "locked" | "unpaid" | "completed";

export const PIPELINE_TABS: { id: PipelineTab; label: string }[] = [
  { id: "all", label: "All Jobs" },
  { id: "ghosted", label: "Ghosted Quotes" },
  { id: "awaiting", label: "Awaiting Confirmation" },
  { id: "locked", label: "Slot Locked" },
  { id: "unpaid", label: "Unpaid Balances" },
  { id: "completed", label: "Completed" },
];

export type Age = "fresh" | "amber" | "red";

/** Age of an unanswered quote: amber after 24h, red after 48h. `offsetMs` lets the demo pretend time has passed. */
export function quoteAge(q: Pick<Quote, "status" | "sent_at">, now: Date, offsetMs = 0): Age {
  if (q.status !== "pending") return "fresh";
  const ageMs = now.getTime() + offsetMs - new Date(q.sent_at).getTime();
  if (ageMs >= 48 * HOUR_MS) return "red";
  if (ageMs >= 24 * HOUR_MS) return "amber";
  return "fresh";
}

export function isGhosted(q: Pick<Quote, "status" | "sent_at">, now: Date, offsetMs = 0): boolean {
  return quoteAge(q, now, offsetMs) !== "fresh";
}

export function filterByTab<T extends Pick<Quote, "status" | "sent_at">>(
  quotes: T[],
  tab: PipelineTab,
  now: Date,
  offsetMs = 0,
): T[] {
  switch (tab) {
    case "all":
      return quotes;
    case "ghosted":
      return quotes.filter((q) => isGhosted(q, now, offsetMs));
    case "awaiting":
      return quotes.filter((q) => q.status === "deposit_claimed");
    case "locked":
      return quotes.filter((q) => q.status === "slot_locked");
    case "unpaid":
      return quotes.filter((q) => q.status === "unpaid_balance");
    case "completed":
      return quotes.filter((q) => q.status === "completed");
  }
}

export interface Kpis {
  /** Unaccepted quotes older than 24h. */
  moneyLeftCents: number;
  /** Balances owed after jobs are done. */
  unpaidCents: number;
  /** Deposits confirmed on live jobs plus full value of completed jobs. */
  lockedCollectedCents: number;
}

export function computeKpis(
  quotes: Pick<Quote, "status" | "sent_at" | "total_cents" | "deposit_cents">[],
  now: Date,
  offsetMs = 0,
): Kpis {
  return {
    moneyLeftCents: sumCents(quotes.filter((q) => isGhosted(q, now, offsetMs)).map((q) => q.total_cents)),
    unpaidCents: sumCents(
      quotes.filter((q) => q.status === "unpaid_balance").map((q) => balanceCents(q.total_cents, q.deposit_cents)),
    ),
    lockedCollectedCents: sumCents(
      quotes.map((q) => {
        if (q.status === "completed") return q.total_cents;
        if (q.status === "slot_locked" || q.status === "unpaid_balance") return q.deposit_cents;
        return 0;
      }),
    ),
  };
}

export const FREE_JOB_LIMIT = 10;

export function hasPaidAccess(p: { subscription_status: string; past_due_since: string | null }, now: Date = new Date()): boolean {
  if (p.subscription_status === "active" || p.subscription_status === "trialing") return true;
  if (p.subscription_status === "past_due" && p.past_due_since) {
    return now.getTime() - new Date(p.past_due_since).getTime() < 7 * 24 * HOUR_MS;
  }
  return false;
}

export function canCreateQuote(
  p: { subscription_status: string; past_due_since: string | null; free_jobs_used: number },
  now: Date = new Date(),
): boolean {
  return hasPaidAccess(p, now) || p.free_jobs_used < FREE_JOB_LIMIT;
}
