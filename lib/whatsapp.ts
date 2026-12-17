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

export function balanceChaseMessage(
  q: { customerName: string; companyName: string; totalCents: number; depositCents: number; link: string },
  lang: Lang = "en",
): string {
  return dict(lang).wa.balance(greetingName(q.customerName), q.companyName, formatMoney(balanceCents(q.totalCents, q.depositCents)), q.link);
}

export function depositNotReceivedMessage(q: { customerName: string; depositCents: number; link: string }, lang: Lang = "en"): string {
  return dict(lang).wa.notReceived(greetingName(q.customerName), formatMoney(q.depositCents), q.link);
}

/** Customer -> contractor after tapping "I've paid", in the language the customer is reading. */
export function customerPaidMessage(
  q: { companyName: string; customerName: string; amountCents: number; invoiceNumber: string | null; kind: "deposit" | "balance" },
  lang: Lang = "en",
): string {
  return dict(lang).wa.customerPaid(q.companyName, q.customerName, q.kind, formatMoney(q.amountCents), q.invoiceNumber);
}

export function customerAcceptMessage(q: { companyName: string; customerName: string; proposedSlot: string }, lang: Lang = "en"): string {
  return dict(lang).wa.customerAccept(q.companyName, q.customerName, q.proposedSlot);
}

export function customerGeneralMessage(q: { companyName: string; customerName: string; invoiceNumber: string | null }, lang: Lang = "en"): string {
  return dict(lang).wa.customerGeneral(q.companyName, q.customerName, q.invoiceNumber);
}
