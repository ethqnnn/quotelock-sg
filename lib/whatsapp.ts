/**
 * wa.me deep links and the message text we pre-fill. No paid WhatsApp APIs.
 */

import { dict } from "./i18n";
import type { Lang } from "./i18n/langs";
import { balanceCents, formatMoney } from "./money";
import { normalizeSgPhone } from "./phone";

/** https://wa.me/65XXXXXXXX?text=... ; without a phone, opens the share sheet to pick a chat. */
export function waLink(phone: string | null | undefined, text: string): string {
  const normalized = phone ? normalizeSgPhone(phone) : null;
  const base = normalized ? `https://wa.me/${normalized}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

interface QuoteMsg {
  customerName: string;
  companyName: string;
  /** "3 × Chemical wash" */
  job: string;
  /** "Thu 17 Dec, 9am – 12pm" */
  slot: string;
  totalCents: number;
  depositCents: number;
  link: string;
}

const TITLE = /^(mr|mrs|ms|mdm|madam|miss|dr|mister|uncle|auntie|aunty)\.?$/i;

/**
 * How the message greets the customer. "Mrs Tan" stays "Mrs Tan" (not "Mrs"), and any other name is
 * used as entered: Singapore names are often surname first ("Tan Ah Kow"), so the first word is not
 * reliably a first name.
 */
export function greetingName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return name;
  if (parts.length > 1 && TITLE.test(parts[0])) return `${parts[0]} ${parts[1]}`;
  return parts.join(" ");
}

/**
 * The quote message, short enough to read in a WhatsApp preview (wording from the design mockups),
 * in the quote's language. With no deposit, the last line asks the customer to confirm the slot.
 */
export function quoteMessage(q: QuoteMsg, lang: Lang = "en"): string {
  const t = dict(lang).wa;
  return [
    t.quoteHello(greetingName(q.customerName), q.companyName),
    t.jobLine(q.job, formatMoney(q.totalCents)),
    t.slotLine(q.slot),
    q.depositCents > 0 ? t.payLine(formatMoney(q.depositCents)) : t.confirmLine,
    q.link,
  ].join("\n");
}

/**
 * Sent by the contractor after "I got it, lock the slot". SlotLock cannot send WhatsApp messages by
 * itself, so this opens a prefilled chat and the contractor taps send.
 */
export function slotLockedMessage(q: { customerName: string; companyName: string; slot: string; depositCents: number; link: string }, lang: Lang = "en"): string {
  const t = dict(lang).wa;
  const paid = q.depositCents > 0 ? formatMoney(q.depositCents) : null;
  return `${t.slotLocked(greetingName(q.customerName), paid, q.slot)}\n\n${q.companyName}\n${q.link}`;
}

interface ChaseMsg {
  customerName: string;
  companyName: string;
  serviceScope: string;
  proposedSlot: string;
  link: string;
}

/** Chase messages escalate gently with chase_count: polite nudge, slot availability, final. */
export function chaseMessage(chaseCount: number, q: ChaseMsg, lang: Lang = "en"): string {
  const t = dict(lang).wa;
  const name = greetingName(q.customerName);
  if (chaseCount <= 0) return t.chase0(name, q.serviceScope, q.companyName, q.link);
  if (chaseCount === 1) return t.chase1(name, q.proposedSlot, q.link);
  return t.chase2(name, q.serviceScope, q.proposedSlot, q.companyName, q.link);
}

/** The balance reminder. Its last line promises the warranty card, or a receipt when the quote has no warranty. */
export function balanceChaseMessage(
  q: { customerName: string; companyName: string; totalCents: number; depositCents: number; link: string; warrantyDays?: number },
  lang: Lang = "en",
): string {
  const t = dict(lang).wa;
  return t.balance(greetingName(q.customerName), q.companyName, formatMoney(balanceCents(q.totalCents, q.depositCents)), q.link, (q.warrantyDays ?? 90) > 0);
}

export function depositNotReceivedMessage(q: { customerName: string; depositCents: number; link: string }, lang: Lang = "en"): string {
  return dict(lang).wa.notReceived(greetingName(q.customerName), formatMoney(q.depositCents), q.link);
}

/**
 * Customer -> contractor, from "Tell [business] on WhatsApp" after "I've paid", in the language the
 * customer is reading: "Hi, I've paid the S$36 deposit for INV-00007 (Fri 18 Dec, 12pm – 3pm)".
 */
export function tellPaidMessage(q: { kind: "deposit" | "balance"; amountCents: number; invoiceNumber: string | null; slot: string }, lang: Lang = "en"): string {
  return dict(lang).wa.tellPaid(q.kind, formatMoney(q.amountCents), q.invoiceNumber, q.slot);
}

/** Customer -> contractor after picking another time: "Hi, I've moved my booking INV-00007 to Sat 19 Dec, 9am – 12pm". */
export function tellMovedMessage(q: { invoiceNumber: string | null; slot: string }, lang: Lang = "en"): string {
  return dict(lang).wa.tellMoved(q.invoiceNumber, q.slot);
}

/** "3 × Chemical wash" or "化学清洗 × 3" -> the service alone, for the reminder sentence. */
export function serviceOnly(job: string): string {
  return job
    .trim()
    .replace(/^\d+\s*×\s*/, "")
    .replace(/\s*×\s*\d+$/, "");
}

/** Contractor -> past customer, from Repeat business, in the language of their last quote. */
export function serviceReminderMessage(q: { customerName: string; companyName: string; job: string; month: string }, lang: Lang = "en"): string {
  return dict(lang).wa.serviceReminder(greetingName(q.customerName), q.companyName, serviceOnly(q.job), q.month);
}

export function customerAcceptMessage(q: { companyName: string; customerName: string; proposedSlot: string }, lang: Lang = "en"): string {
  return dict(lang).wa.customerAccept(q.companyName, q.customerName, q.proposedSlot);
}

export function customerGeneralMessage(q: { companyName: string; customerName: string; invoiceNumber: string | null }, lang: Lang = "en"): string {
  return dict(lang).wa.customerGeneral(q.companyName, q.customerName, q.invoiceNumber);
}
