/**
 * wa.me deep links and the message text we pre-fill. No paid WhatsApp APIs.
 */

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
 * The quote message, short enough to read in a WhatsApp preview (wording from the design mockups).
 * With no deposit, the last line asks the customer to confirm the slot instead.
 */
export function quoteMessage(q: QuoteMsg): string {
  const last = q.depositCents > 0 ? `Pay the ${formatMoney(q.depositCents)} deposit to lock your slot:` : "Confirm your slot here:";
  return [
    `Hi ${greetingName(q.customerName)}, here is your quote from ${q.companyName}.`,
    `${q.job}: ${formatMoney(q.totalCents)}`,
    `Slot: ${q.slot}`,
    last,
    q.link,
  ].join("\n");
}

/**
 * Sent by the contractor after "I got it, lock the slot". SlotLock cannot send WhatsApp messages by
 * itself, so this opens a prefilled chat and the contractor taps send.
 */
export function slotLockedMessage(q: { customerName: string; companyName: string; slot: string; depositCents: number; link: string }): string {
  const paid = q.depositCents > 0 ? `We have received your ${formatMoney(q.depositCents)} deposit. ` : "";
  return `Hi ${greetingName(q.customerName)}, ${paid}Your slot is confirmed: ${q.slot}. See you then!\n\n${q.companyName}\n${q.link}`;
}

interface ChaseMsg {
  customerName: string;
  companyName: string;
  serviceScope: string;
  proposedSlot: string;
  link: string;
}

/** Chase messages escalate gently with chase_count: polite nudge, slot availability, final. */
export function chaseMessage(chaseCount: number, q: ChaseMsg): string {
  const name = greetingName(q.customerName);
  if (chaseCount <= 0) {
    return `Hi ${name}, just checking if you had a chance to look at the quote for ${q.serviceScope} from ${q.companyName}. You can view it and lock the slot here: ${q.link}\n\nThank you!`;
  }
  if (chaseCount === 1) {
    return `Hi ${name}, a quick update: the ${q.proposedSlot} slot is still available but our schedule is filling up. If you would like to keep it, you can lock it here: ${q.link}\n\nIf another timing works better, just let me know.`;
  }
  return `Hi ${name}, this is a final follow-up on your ${q.serviceScope} quote. We will release the ${q.proposedSlot} slot to other customers soon. If you still need the service, you can confirm here: ${q.link}\n\nNo worries if not, thank you for considering ${q.companyName}!`;
}

export function balanceChaseMessage(q: {
  customerName: string;
  companyName: string;
  totalCents: number;
  depositCents: number;
  link: string;
}): string {
  return `Hi ${greetingName(q.customerName)}, thank you for choosing ${q.companyName}! The remaining balance of ${formatMoney(
    balanceCents(q.totalCents, q.depositCents),
  )} can be paid by PayNow here (the QR code shows the exact amount): ${q.link}\n\nOnce paid, your warranty card will appear on the same page. Thank you!`;
}

export function depositNotReceivedMessage(q: { customerName: string; depositCents: number; link: string }): string {
  return `Hi ${greetingName(q.customerName)}, we have not received the ${formatMoney(
    q.depositCents,
  )} deposit in our account yet. Could you check your banking app, or send a screenshot of the transfer? You can pay again here if needed: ${q.link}\n\nThank you!`;
}

/** Customer -> contractor after tapping "I have PayNow'd". */
export function customerPaidMessage(q: { companyName: string; customerName: string; amountCents: number; invoiceNumber: string | null; kind: "deposit" | "balance" }): string {
  const what = q.kind === "deposit" ? "deposit" : "remaining balance";
  const ref = q.invoiceNumber ? ` (${q.invoiceNumber})` : "";
  return `Hi ${q.companyName}, this is ${q.customerName}. I have paid the ${what} of ${formatMoney(q.amountCents)} by PayNow${ref}. Please confirm, thank you!`;
}

export function customerAcceptMessage(q: { companyName: string; customerName: string; proposedSlot: string }): string {
  return `Hi ${q.companyName}, this is ${q.customerName}. I accept the quote for ${q.proposedSlot}. Thank you!`;
}
