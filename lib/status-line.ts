/**
 * Status as a short coloured sentence (DESIGN-SPEC rule 5), not a badge: amber-ink "No reply for 2 days",
 * pine "Says they paid the S$18 deposit", red "Overdue, done 9 days ago". Pure, so it is unit tested and
 * shared by Home, Quotes, Money and the demo.
 */

import { balanceCents, formatMoney } from "./money";
import { OVERDUE_DAYS } from "./pipeline";
import { daysBetween, dayLabel, quoteSlot } from "./slots";
import { formatSgDate, HOUR_MS, sgDateString } from "./time";
import type { Quote } from "./types";

export type StatusTone = "amber" | "pine" | "red" | "sub";

export interface StatusLine {
  text: string;
  tone: StatusTone;
}

type StatusQuote = Pick<
  Quote,
  "status" | "sent_at" | "deposit_cents" | "total_cents" | "job_done_at" | "balance_claimed_at" | "warranty_expiry" | "slot_date" | "slot_window"
>;

/** "today", "yesterday", "3 days ago": Singapore calendar days. */
export function daysAgoText(iso: string, now: Date): string {
  const n = Math.max(0, daysBetween(sgDateString(new Date(iso)), sgDateString(now)));
  return n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
}

/** "3 hours", "2 days": how long a quote has gone without a reply. */
function waited(iso: string, now: Date): string {
  const h = Math.max(0, (now.getTime() - new Date(iso).getTime()) / HOUR_MS);
  if (h < 1) return "under an hour";
  if (h < 24) return `${Math.floor(h)} hour${Math.floor(h) === 1 ? "" : "s"}`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}


export function statusLine(q: StatusQuote, now: Date, offsetMs = 0): StatusLine {
  const at = new Date(now.getTime() + offsetMs);
  switch (q.status) {
    case "pending": {
      const h = (at.getTime() - new Date(q.sent_at).getTime()) / HOUR_MS;
      if (h < 1) return { text: "Sent just now, waiting for a reply", tone: "amber" };
      if (h < 24) return { text: `Sent ${waited(q.sent_at, at)} ago, waiting for a reply`, tone: "amber" };
      return { text: `No reply for ${waited(q.sent_at, at)}`, tone: "amber" };
    }
    case "deposit_claimed":
      return { text: `Says they paid the ${formatMoney(q.deposit_cents)} deposit`, tone: "pine" };
    case "slot_locked": {
      const s = quoteSlot(q);
      if (s && s.date < sgDateString(at)) return { text: `Job day was ${dayLabel(s.date)}. Done?`, tone: "amber" };
      return { text: q.deposit_cents > 0 ? "Deposit paid, slot locked" : "Slot locked", tone: "pine" };
    }
    case "unpaid_balance": {
      const balance = formatMoney(balanceCents(q.total_cents, q.deposit_cents));
      if (q.balance_claimed_at) return { text: `Says they paid the ${balance} balance`, tone: "pine" };
      if (!q.job_done_at) return { text: "Balance due", tone: "amber" };
      const overdue = at.getTime() - new Date(q.job_done_at).getTime() >= OVERDUE_DAYS * 24 * HOUR_MS;
      return { text: `${overdue ? "Overdue" : "Balance due"}, done ${daysAgoText(q.job_done_at, at)}`, tone: overdue ? "red" : "amber" };
    }
    case "completed":
      return { text: q.warranty_expiry ? `Paid in full, warranty until ${formatSgDate(q.warranty_expiry)}` : "Paid in full", tone: "sub" };
    case "cancelled":
      return { text: "Cancelled", tone: "sub" };
  }
}

export const TONE_CLASS: Record<StatusTone, string> = {
  amber: "text-amber-ink",
  pine: "text-pine",
  red: "text-red",
  sub: "text-sub",
};
