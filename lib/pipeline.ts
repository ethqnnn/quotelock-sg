/**
 * Dashboard maths: ghosting age, quote groups and the Money summary. Pure functions, shared by the real
 * dashboard and the demo sandbox.
 */

import { balanceCents, sumCents } from "./money";
import { HOUR_MS, sgDateString } from "./time";
import type { Quote } from "./types";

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

/** The four groups on the Quotes screen. */
export type QuoteGroup = "action" | "waiting" | "locked" | "done";

export const QUOTE_GROUPS: { id: QuoteGroup; label: string; empty: string }[] = [
  { id: "action", label: "Needs action", empty: "Nothing needs you right now." },
  { id: "waiting", label: "Waiting", empty: "No quotes waiting for a reply." },
  { id: "locked", label: "Locked", empty: "No locked slots yet. A slot locks when the deposit arrives." },
  { id: "done", label: "Done", empty: "Finished jobs show here." },
];

/**
 * Which group a quote belongs in:
 * - action: the customer says they paid (check the bank), a balance is owed, or a quote has had no reply for 24h
 * - waiting: sent, no reply yet, under 24h
 * - locked: deposit in, job not done
 * - done: paid in full, or cancelled
 */
export function quoteGroup(q: Pick<Quote, "status" | "sent_at">, now: Date, offsetMs = 0): QuoteGroup {
  switch (q.status) {
    case "deposit_claimed":
    case "unpaid_balance":
      return "action";
    case "pending":
      return isGhosted(q, now, offsetMs) ? "action" : "waiting";
    case "slot_locked":
      return "locked";
    case "completed":
    case "cancelled":
      return "done";
  }
}

const ACTION_RANK: Partial<Record<Quote["status"], number>> = { deposit_claimed: 0, unpaid_balance: 1, pending: 2 };
const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);

type Groupable = Pick<Quote, "status" | "sent_at" | "job_done_at" | "updated_at">;

/**
 * Quotes sorted into groups. Needs action: payments to confirm first, then balances owed (oldest job
 * first), then ghosted quotes (oldest first). Waiting and Locked: newest sent first. Done: most recent first.
 */
export function groupQuotes<T extends Groupable>(quotes: T[], now: Date, offsetMs = 0): Record<QuoteGroup, T[]> {
  const out: Record<QuoteGroup, T[]> = { action: [], waiting: [], locked: [], done: [] };
  for (const q of quotes) out[quoteGroup(q, now, offsetMs)].push(q);
  out.action.sort((a, b) => {
    const r = (ACTION_RANK[a.status] ?? 9) - (ACTION_RANK[b.status] ?? 9);
    if (r !== 0) return r;
    if (a.status === "unpaid_balance") return time(a.job_done_at) - time(b.job_done_at);
    return time(a.sent_at) - time(b.sent_at);
  });
  out.waiting.sort((a, b) => time(b.sent_at) - time(a.sent_at));
  out.locked.sort((a, b) => time(b.sent_at) - time(a.sent_at));
  out.done.sort((a, b) => time(b.updated_at) - time(a.updated_at));
  return out;
}

/** Old ?tab= links (emails sent before the redesign) open the matching group. */
export function groupFromParam(v: string | string[] | undefined): QuoteGroup | null {
  const s = Array.isArray(v) ? v[0] : v;
  switch (s) {
    case "action":
    case "ghosted":
    case "awaiting":
    case "unpaid":
      return "action";
    case "waiting":
      return "waiting";
    case "locked":
      return "locked";
    case "done":
    case "completed":
      return "done";
    default:
      return null;
  }
}

/** A balance is overdue this many days after the job was marked done. */
export const OVERDUE_DAYS = 7;

type MoneyQuote = Pick<Quote, "status" | "total_cents" | "deposit_cents" | "deposit_confirmed_at" | "job_done_at" | "fully_paid_at">;

export interface MoneySummary<T> {
  /** Deposits marked received in the current Singapore month (excludes cancelled jobs). */
  depositsThisMonthCents: number;
  depositsThisMonth: T[];
  /** Balances marked paid in the current Singapore month. */
  balancesPaidThisMonthCents: number;
  /** Balances owed on jobs done less than OVERDUE_DAYS ago. */
  dueCents: number;
  due: T[];
  /** Balances owed on jobs done OVERDUE_DAYS or more ago. Oldest first. */
  overdueCents: number;
  overdue: T[];
  /** Customers say they paid a deposit; not confirmed yet. */
  toConfirmCents: number;
}

export function moneySummary<T extends MoneyQuote>(quotes: T[], now: Date): MoneySummary<T> {
  const month = sgDateString(now).slice(0, 7);
  const inMonth = (iso: string | null) => iso !== null && sgDateString(new Date(iso)).slice(0, 7) === month;
  const overdueBefore = now.getTime() - OVERDUE_DAYS * 24 * HOUR_MS;

  const depositsThisMonth = quotes
    .filter((q) => q.status !== "cancelled" && q.deposit_cents > 0 && inMonth(q.deposit_confirmed_at))
    .sort((a, b) => time(b.deposit_confirmed_at) - time(a.deposit_confirmed_at));
  const balancesPaid = quotes.filter((q) => q.status === "completed" && inMonth(q.fully_paid_at));
  const owed = quotes
    .filter((q) => q.status === "unpaid_balance")
    .sort((a, b) => time(a.job_done_at) - time(b.job_done_at));
  const overdue = owed.filter((q) => time(q.job_done_at) <= overdueBefore);
  const due = owed.filter((q) => time(q.job_done_at) > overdueBefore);
  const balance = (q: MoneyQuote) => balanceCents(q.total_cents, q.deposit_cents);

  return {
    depositsThisMonthCents: sumCents(depositsThisMonth.map((q) => q.deposit_cents)),
    depositsThisMonth,
    balancesPaidThisMonthCents: sumCents(balancesPaid.map(balance)),
    dueCents: sumCents(due.map(balance)),
    due,
    overdueCents: sumCents(overdue.map(balance)),
    overdue,
    toConfirmCents: sumCents(quotes.filter((q) => q.status === "deposit_claimed").map((q) => q.deposit_cents)),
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
