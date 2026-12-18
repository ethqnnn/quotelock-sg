/**
 * Status as a short coloured sentence (DESIGN-SPEC rule 5), not a badge: amber-ink "No reply for 2 days",
 * pine "Says they paid the S$18 deposit", red "Overdue, done 9 days ago". Pure, so it is unit tested and
 * shared by Home, Quotes, Money and the demo.
 */

import { recentlyMoved } from "./customer-slot";
import { dict } from "./i18n";
import { fullDate } from "./i18n/dates";
import type { Lang } from "./i18n/langs";
import { balanceCents, formatMoney } from "./money";
import { OVERDUE_DAYS } from "./pipeline";
import { daysBetween, dayLabel, holdExpired, quoteSlot, slotLabel } from "./slots";
import { HOUR_MS, sgDateString } from "./time";
import type { Quote } from "./types";

export type StatusTone = "amber" | "pine" | "red" | "sub";

export interface StatusLine {
  text: string;
  tone: StatusTone;
}

type StatusQuote = Pick<
  Quote,
  "status" | "sent_at" | "deposit_cents" | "total_cents" | "job_done_at" | "balance_claimed_at" | "warranty_expiry" | "slot_date" | "slot_window"
> &
  Partial<Pick<Quote, "hold_until" | "moved_at" | "prev_slot_date" | "prev_slot_window" | "proof_uploaded_at">>;


/** "today", "yesterday", "3 days ago": Singapore calendar days. */
export function daysAgoText(iso: string, now: Date, lang: Lang = "en"): string {
  const t = dict(lang).status;
  const n = Math.max(0, daysBetween(sgDateString(new Date(iso)), sgDateString(now)));
  return n === 0 ? t.today : n === 1 ? t.yesterday : t.daysAgo(n);
}

/** "3 hours", "2 days": how long a quote has gone without a reply. */
function waited(iso: string, now: Date, lang: Lang): string {
  const t = dict(lang).status;
  const h = Math.max(0, (now.getTime() - new Date(iso).getTime()) / HOUR_MS);
  if (h < 1) return t.underHour;
  if (h < 24) return t.hours(Math.floor(h));
  return t.days(Math.floor(h / 24));
}

export function statusLine(q: StatusQuote, now: Date, offsetMs = 0, lang: Lang = "en"): StatusLine {
  const t = dict(lang).status;
  const at = new Date(now.getTime() + offsetMs);
  switch (q.status) {
    case "pending": {
      const s = quoteSlot(q);
      if (recentlyMoved(q, at) && s) {
        const was = q.prev_slot_date && q.prev_slot_window ? slotLabel({ date: q.prev_slot_date, window: q.prev_slot_window }, lang) : "";
        return { text: t.moved(slotLabel(s, lang), was), tone: "pine" };
      }
      if (holdExpired({ status: q.status, hold_until: q.hold_until }, at)) return { text: t.noReplyOpen(waited(q.sent_at, at, lang)), tone: "amber" };
      const h = (at.getTime() - new Date(q.sent_at).getTime()) / HOUR_MS;
      if (h < 1) return { text: t.sentJustNow, tone: "amber" };
      if (h < 24) return { text: t.sentAgo(waited(q.sent_at, at, lang)), tone: "amber" };
      return { text: t.noReply(waited(q.sent_at, at, lang)), tone: "amber" };
    }
    case "deposit_claimed":
      return { text: q.proof_uploaded_at ? t.saysPaidDepositProof(formatMoney(q.deposit_cents)) : t.saysPaidDeposit(formatMoney(q.deposit_cents)), tone: "pine" };
    case "slot_locked": {
      const s = quoteSlot(q);
      if (s && s.date < sgDateString(at)) return { text: t.jobDayWas(dayLabel(s.date, lang)), tone: "amber" };
      return { text: q.deposit_cents > 0 ? t.depositPaidLocked : t.slotLocked, tone: "pine" };
    }
    case "unpaid_balance": {
      const balance = formatMoney(balanceCents(q.total_cents, q.deposit_cents));
      if (q.balance_claimed_at) return { text: t.saysPaidBalance(balance), tone: "pine" };
      if (!q.job_done_at) return { text: t.balanceDue, tone: "amber" };
      const overdue = at.getTime() - new Date(q.job_done_at).getTime() >= OVERDUE_DAYS * 24 * HOUR_MS;
      return { text: t.doneAgo(overdue ? t.overdue : t.balanceDue, daysAgoText(q.job_done_at, at, lang)), tone: overdue ? "red" : "amber" };
    }
    case "completed":
      return { text: q.warranty_expiry ? t.paidWarranty(fullDate(q.warranty_expiry, lang)) : t.paidFull, tone: "sub" };
    case "cancelled":
      return { text: t.cancelled, tone: "sub" };
  }
}

export const TONE_CLASS: Record<StatusTone, string> = {
  amber: "text-amber-ink",
  pine: "text-pine",
  red: "text-red",
  sub: "text-sub",
};
