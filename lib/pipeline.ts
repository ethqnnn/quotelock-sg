/**
 * Dashboard maths: ghosting age, quote groups and the Money summary. Pure functions, shared by the real
 * dashboard and the demo sandbox.
 */

import { balanceCents, sumCents } from "./money";
import { quoteSlot } from "./slots";
import { recentlyMoved } from "./customer-slot";
import { addDaysToDateString, HOUR_MS, sgDateString } from "./time";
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
  { id: "action", label: "Needs you", empty: "Nothing needs you right now." },
  { id: "waiting", label: "Waiting", empty: "No quotes waiting for a reply." },
  { id: "locked", label: "Booked", empty: "No booked jobs yet. A slot locks when the deposit arrives." },
  { id: "done", label: "Done", empty: "Finished jobs show here." },
];

/**
 * Which group a quote belongs in:
 * - action: the customer says they paid (check the bank), a balance is owed, a quote has had no reply for
 *   24h, or the customer moved the slot in the last 24h
 * - waiting: sent, no reply yet, under 24h
 * - locked: deposit in, job not done
 * - done: paid in full, or cancelled
 */
export function quoteGroup(q: Pick<Quote, "status" | "sent_at"> & Partial<Pick<Quote, "moved_at">>, now: Date, offsetMs = 0): QuoteGroup {
  switch (q.status) {
    case "deposit_claimed":
    case "unpaid_balance":
      return "action";
    case "pending":
      // A customer who just moved their slot shows in Needs you, so the contractor sees the change.
      return isGhosted(q, now, offsetMs) || recentlyMoved(q, new Date(now.getTime() + offsetMs)) ? "action" : "waiting";
    case "slot_locked":
      return "locked";
    case "completed":
    case "cancelled":
      return "done";
  }
}

const ACTION_RANK: Partial<Record<Quote["status"], number>> = { deposit_claimed: 0, unpaid_balance: 1, pending: 2 };
const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);

type Groupable = Pick<Quote, "status" | "sent_at" | "job_done_at" | "updated_at"> & Partial<Pick<Quote, "moved_at" | "fully_paid_at">>;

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
  // Paid jobs by when they were paid: a service reminder (0009) touches updated_at and must not reorder them.
  out.done.sort((a, b) => time(b.fully_paid_at ?? b.updated_at) - time(a.fully_paid_at ?? a.updated_at));
  return out;
}

/** True when a booked job's day has passed: time to mark it done. */
export function jobDayPassed(q: Pick<Quote, "status" | "slot_date" | "slot_window">, now: Date): boolean {
  const s = quoteSlot(q);
  return q.status === "slot_locked" && s !== null && s.date < sgDateString(now);
}

/**
 * Home's "Needs you": everything in the action group, then booked jobs whose day has passed (so the
 * contractor remembers to mark them done and collect the balance).
 */
export function needsYou<T extends Groupable & Pick<Quote, "slot_date" | "slot_window">>(quotes: T[], now: Date, offsetMs = 0): T[] {
  const at = new Date(now.getTime() + offsetMs);
  const g = groupQuotes(quotes, now, offsetMs);
  const pastJobs = g.locked.filter((q) => jobDayPassed(q, at)).sort((a, b) => (a.slot_date ?? "").localeCompare(b.slot_date ?? ""));
  return [...g.action, ...pastJobs];
}

/** Booked (locked) jobs from today through the next 6 days, soonest first. */
export function bookedThisWeek<T extends Pick<Quote, "status" | "slot_date" | "slot_window">>(quotes: T[], now: Date): T[] {
  const today = sgDateString(now);
  const end = addDaysToDateString(today, 6);
  const order = { am: 0, pm: 1, eve: 2 } as const;
  return quotes
    .filter((q) => {
      const s = quoteSlot(q);
      return q.status === "slot_locked" && s !== null && s.date >= today && s.date <= end;
    })
    .sort((a, b) => (a.slot_date ?? "").localeCompare(b.slot_date ?? "") || order[a.slot_window!] - order[b.slot_window!]);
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
  /** Every balance owed (overdue first, oldest job first), and its total. */
  owed: T[];
  owedCents: number;
  /** Payments marked received this month, newest first: deposits, balances and jobs paid in one go. */
  cameIn: CameIn<T>[];
  cameInCents: number;
}

export interface CameIn<T> {
  quote: T;
  kind: "deposit" | "balance" | "full";
  cents: number;
  at: string;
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

  const cameIn: CameIn<T>[] = [
    ...depositsThisMonth.map((q) => ({ quote: q, kind: "deposit" as const, cents: q.deposit_cents, at: q.deposit_confirmed_at! })),
    ...balancesPaid
      .filter((q) => balance(q) > 0)
      .map((q) => ({ quote: q, kind: q.deposit_cents > 0 ? ("balance" as const) : ("full" as const), cents: balance(q), at: q.fully_paid_at! })),
  ].sort((a, b) => time(b.at) - time(a.at));

  return {
    owed: [...overdue, ...due],
    owedCents: sumCents([...overdue, ...due].map(balance)),
    cameIn,
    cameInCents: sumCents(cameIn.map((c) => c.cents)),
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
