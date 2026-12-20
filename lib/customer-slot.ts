/**
 * Step D rules for the customer page: the hold, moving the slot, and payment screenshots. Pure, so the
 * server (with the database) and the demo (with localStorage) behave the same.
 */

import { HOUR_MS } from "./time";
import { holdExpired, isIsoDate, isSlotWindow, openSlots, quoteSlot, slotKey, takenSlots, type HoldFields, type Slot, type SlotFields } from "./slots";
import { maskSgPhone } from "./phone";
import type { PublicQuote, PublicQuoteSource, Quote, QuoteStatus, SlotAvailability } from "./types";

/** How long a sent (or moved) quote holds its slot. The database sets the same 24 hours. */
export const HOLD_MS = 24 * HOUR_MS;
/** At most 3 moves per quote (checked again by reslot_quote). */
export const MAX_MOVES = 3;
/** At most 3 payment screenshots per quote (checked again by a constraint). */
export const MAX_PROOFS = 3;
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Board days offered when picking another time (about two weeks). */
export const RESLOT_DAYS = 10;

/** The customer may move the time while waiting to pay, or while the contractor checks the payment. */
const MOVABLE: QuoteStatus[] = ["pending", "deposit_claimed"];

type AvailabilityQuote = SlotFields & HoldFields & Pick<Quote, "id" | "move_count">;

/**
 * What the customer can do with the time, from the contractor's quotes (only their slots and holds are
 * read). `taken`: the hold has passed and someone else now has the slot.
 */
export function availabilityFor(quote: AvailabilityQuote, ownerQuotes: (SlotFields & HoldFields & { id: string })[], now: Date): SlotAvailability {
  const taken = takenSlots(ownerQuotes, now, quote.id);
  const own = quoteSlot(quote);
  const isTaken = own !== null && holdExpired(quote, now) && taken.has(slotKey(own));
  const canMove = MOVABLE.includes(quote.status) && quote.move_count < MAX_MOVES;
  return {
    taken: isTaken,
    openSlots: canMove ? openSlots(taken, now, RESLOT_DAYS).filter((s) => !own || slotKey(s) !== slotKey(own)) : [],
  };
}

export type ReslotCheck = { ok: true } | { ok: false; error: ReslotError };
export type ReslotError = "RESLOT_BAD_SLOT" | "RESLOT_NOT_ALLOWED" | "RESLOT_LIMIT" | "RESLOT_SAME" | "RESLOT_TAKEN" | "RESLOT_PAST";

/** The same checks reslot_quote makes, for the demo and for a friendly answer before the database call. */
export function checkReslot(quote: AvailabilityQuote, slot: Slot, ownerQuotes: (SlotFields & HoldFields & { id: string })[], now: Date): ReslotCheck {
  if (!isIsoDate(slot.date) || !isSlotWindow(slot.window)) return { ok: false, error: "RESLOT_BAD_SLOT" };
  if (!MOVABLE.includes(quote.status)) return { ok: false, error: "RESLOT_NOT_ALLOWED" };
  if (quote.move_count >= MAX_MOVES) return { ok: false, error: "RESLOT_LIMIT" };
  const own = quoteSlot(quote);
  if (own && slotKey(own) === slotKey(slot)) return { ok: false, error: "RESLOT_SAME" };
  const open = availabilityFor(quote, ownerQuotes, now).openSlots;
  if (!open.some((s) => slotKey(s) === slotKey(slot))) {
    return takenSlots(ownerQuotes, now, quote.id).has(slotKey(slot)) ? { ok: false, error: "RESLOT_TAKEN" } : { ok: false, error: "RESLOT_BAD_SLOT" };
  }
  return { ok: true };
}

/** English messages for the reslot errors (translated on the page through dict.server). */
export const RESLOT_MESSAGES: Record<ReslotError | "RESLOT_NOT_FOUND", string> = {
  RESLOT_BAD_SLOT: "That time is not available. Please pick another.",
  RESLOT_PAST: "That time is not available. Please pick another.",
  RESLOT_NOT_ALLOWED: "This booking can no longer be moved. Please message the contractor.",
  RESLOT_LIMIT: "This booking has been moved 3 times already. Please message the contractor.",
  RESLOT_SAME: "That is already your time.",
  RESLOT_TAKEN: "Someone has just taken that time. Please pick another.",
  RESLOT_NOT_FOUND: "Quote not found.",
};

/** The message for a database error, or null when it is not one of ours. */
export function reslotMessage(dbMessage: string | undefined): string | null {
  const code = (Object.keys(RESLOT_MESSAGES) as (keyof typeof RESLOT_MESSAGES)[]).find((k) => dbMessage?.includes(k));
  return code ? RESLOT_MESSAGES[code] : null;
}

/** The customer moved the slot in the last 24 hours (shown in Needs you). */
export function recentlyMoved(q: Partial<Pick<Quote, "status" | "moved_at">>, now: Date): boolean {
  if (!q.moved_at || (q.status !== "pending" && q.status !== "deposit_claimed")) return false;
  const age = now.getTime() - new Date(q.moved_at).getTime();
  return age >= 0 && age < 24 * HOUR_MS;
}

/** Payment is blocked when the slot was given away: the customer must pick another time first. */
export const SLOT_GIVEN_AWAY = "This time was given to someone else. Pick another time.";

/** Screenshots are accepted after "I've paid", while the contractor checks. */
export function canSendProof(q: Pick<Quote, "status" | "balance_claimed_at" | "proof_count">): boolean {
  const claimed = q.status === "deposit_claimed" || (q.status === "unpaid_balance" && Boolean(q.balance_claimed_at));
  return claimed && q.proof_count < MAX_PROOFS;
}

/**
 * The image type from its first bytes (never trust the browser's type or the file name), or null when
 * it is not a JPEG, PNG or WebP.
 */
export function sniffImageType(b: Uint8Array): (typeof PROOF_TYPES)[number] | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * Fields of a quote the customer page may see. An explicit copy, so a new column never leaks. The
 * phone number is masked here, on the server: the full number never reaches the page (Phase 7).
 */
export function publicQuote(q: PublicQuoteSource): PublicQuote {
  return {
    id: q.id,
    customer_name: q.customer_name,
    customer_phone_masked: maskSgPhone(q.customer_phone),
    service_scope: q.service_scope,
    proposed_slot: q.proposed_slot,
    slot_date: q.slot_date ?? null,
    slot_window: q.slot_window ?? null,
    customer_language: q.customer_language ?? "en",
    total_cents: q.total_cents,
    deposit_cents: q.deposit_cents,
    status: q.status,
    created_at: q.created_at,
    sent_at: q.sent_at,
    deposit_claimed_at: q.deposit_claimed_at,
    deposit_confirmed_at: q.deposit_confirmed_at,
    balance_claimed_at: q.balance_claimed_at,
    job_done_at: q.job_done_at,
    fully_paid_at: q.fully_paid_at,
    warranty_expiry: q.warranty_expiry,
    invoice_number: q.invoice_number,
    hold_until: q.hold_until ?? null,
    proof_uploaded_at: q.proof_uploaded_at ?? null,
    proof_count: q.proof_count ?? 0,
    moved_at: q.moved_at ?? null,
    move_count: q.move_count ?? 0,
  };
}
