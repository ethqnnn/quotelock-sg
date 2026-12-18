/**
 * Repeat business (DESIGN-SPEC section 7, item 9): customers due for a service, and returning
 * customers. Pure, so Home, the demo and tests share it. No table: customers are grouped from quotes.
 */

import { normalizeSgPhone } from "./phone";
import { DAY_MS } from "./time";
import type { Quote } from "./types";

/** A customer is due when their latest completed job is more than this many days old. */
export const DUE_AFTER_DAYS = 90;
/** After "Remind", the customer is hidden for this many days. */
export const REMIND_HIDE_DAYS = 30;
/**
 * An unanswered quote counts as open (so the customer is not due) for this many days after it was
 * sent. Older pending quotes were never answered; they no longer stop a reminder.
 */
export const PENDING_OPEN_DAYS = 30;

type RepeatQuote = Pick<
  Quote,
  "id" | "customer_name" | "customer_phone" | "status" | "sent_at" | "job_done_at" | "fully_paid_at" | "service_reminded_at"
>;

/**
 * Who a quote is for. The real app groups by phone number. The demo gives every sample customer the
 * contractor's own number (so WhatsApp never opens a stranger's chat), so it also groups by name.
 */
export function customerKey(q: Pick<Quote, "customer_phone" | "customer_name">, byName = false): string {
  const phone = normalizeSgPhone(q.customer_phone) ?? q.customer_phone.replace(/\D/g, "");
  return byName ? `${phone}|${q.customer_name.trim().toLowerCase()}` : phone;
}

/** When the job was done: job_done_at, or for older rows the payment time. */
function doneAt(q: RepeatQuote): number | null {
  const v = q.job_done_at ?? q.fully_paid_at;
  return v ? new Date(v).getTime() : null;
}

/** Still in progress: booked, waiting on payment, or a quote sent recently that may still be answered. */
export function isOpenQuote(q: Pick<Quote, "status" | "sent_at">, now: Date): boolean {
  switch (q.status) {
    case "deposit_claimed":
    case "slot_locked":
    case "unpaid_balance":
      return true;
    case "pending":
      return now.getTime() - new Date(q.sent_at).getTime() < PENDING_OPEN_DAYS * DAY_MS;
    default:
      return false;
  }
}

export interface DueCustomer<Q> {
  key: string;
  /** Their latest completed quote: the reminder is stamped on it, and its language is used. */
  last: Q;
  doneAt: number;
}

/**
 * Customers whose latest completed job was more than 90 days ago, with no open quote, and not
 * reminded in the last 30 days. Longest-waiting first.
 */
export function dueForService<Q extends RepeatQuote>(quotes: Q[], now: Date, byName = false): DueCustomer<Q>[] {
  const groups = new Map<string, Q[]>();
  for (const q of quotes) {
    const k = customerKey(q, byName);
    const list = groups.get(k);
    if (list) list.push(q);
    else groups.set(k, [q]);
  }
  const out: DueCustomer<Q>[] = [];
  const t = now.getTime();
  for (const [key, list] of groups) {
    if (list.some((q) => isOpenQuote(q, now))) continue;
    let last: Q | null = null;
    let lastDone = -Infinity;
    for (const q of list) {
      const d = q.status === "completed" ? doneAt(q) : null;
      if (d !== null && d > lastDone) {
        last = q;
        lastDone = d;
      }
    }
    if (!last || t - lastDone <= DUE_AFTER_DAYS * DAY_MS) continue;
    const reminded = last.service_reminded_at ? new Date(last.service_reminded_at).getTime() : null;
    if (reminded !== null && t - reminded < REMIND_HIDE_DAYS * DAY_MS) continue;
    out.push({ key, last, doneAt: lastDone });
  }
  return out.sort((a, b) => a.doneAt - b.doneAt);
}

/**
 * Ids of open quotes from returning customers: the same customer has a job completed before this
 * quote was sent. Shown as "Returning customer" on the quote.
 */
export function returningQuoteIds(quotes: RepeatQuote[], now: Date, byName = false): Set<string> {
  const firstDone = new Map<string, number>();
  for (const q of quotes) {
    const d = q.status === "completed" ? doneAt(q) : null;
    if (d === null) continue;
    const k = customerKey(q, byName);
    firstDone.set(k, Math.min(firstDone.get(k) ?? Infinity, d));
  }
  const ids = new Set<string>();
  for (const q of quotes) {
    if (q.status === "completed" || q.status === "cancelled") continue;
    const first = firstDone.get(customerKey(q, byName));
    if (first !== undefined && first < new Date(q.sent_at).getTime() && now.getTime() >= first) ids.add(q.id);
  }
  return ids;
}
