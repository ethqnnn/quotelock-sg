/**
 * The quote status machine. This is the ONLY place that decides which status changes are allowed
 * and what timestamps they set. Server actions (real app) and the demo sandbox both call
 * `applyQuoteAction`.
 *
 *   pending -> deposit_claimed -> slot_locked -> unpaid_balance -> completed
 *   pending -> slot_locked            (owner confirms manually, or customer accepts a S$0-deposit quote)
 *   slot_locked -> completed          (job done and nothing left to pay)
 *   deposit_claimed -> pending        (owner: "Not received")
 *   pending | deposit_claimed | slot_locked -> cancelled (owner)
 */

import { balanceCents } from "./money";
import { addDaysToDateString, sgDateString } from "./time";
import { QUOTE_STATUSES, type Quote, type QuoteStatus } from "./types";

export type Actor = "customer" | "owner";

export type QuoteAction =
  | "customer_claim_deposit"
  | "customer_accept"
  | "customer_claim_balance"
  | "owner_confirm_deposit"
  | "owner_reject_deposit"
  | "owner_mark_done"
  | "owner_mark_paid"
  | "owner_cancel";

export type OwnerAction = Extract<QuoteAction, `owner_${string}`>;
export type CustomerAction = Extract<QuoteAction, `customer_${string}`>;

export const OWNER_ACTIONS: readonly OwnerAction[] = [
  "owner_confirm_deposit",
  "owner_reject_deposit",
  "owner_mark_done",
  "owner_mark_paid",
  "owner_cancel",
];
export const CUSTOMER_ACTIONS: readonly CustomerAction[] = [
  "customer_claim_deposit",
  "customer_accept",
  "customer_claim_balance",
];

/** Every status edge that may ever happen. Anything else is blocked. */
export const ALLOWED_TRANSITIONS: Record<QuoteStatus, readonly QuoteStatus[]> = {
  pending: ["deposit_claimed", "slot_locked", "cancelled"],
  deposit_claimed: ["slot_locked", "pending", "cancelled"],
  slot_locked: ["unpaid_balance", "completed", "cancelled"],
  unpaid_balance: ["completed"],
  completed: [],
  cancelled: [],
};

export function canTransition(from: QuoteStatus, to: QuoteStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

const ACTION_ACTOR: Record<QuoteAction, Actor> = {
  customer_claim_deposit: "customer",
  customer_accept: "customer",
  customer_claim_balance: "customer",
  owner_confirm_deposit: "owner",
  owner_reject_deposit: "owner",
  owner_mark_done: "owner",
  owner_mark_paid: "owner",
  owner_cancel: "owner",
};

const ACTION_FROM: Record<QuoteAction, readonly QuoteStatus[]> = {
  customer_claim_deposit: ["pending"],
  customer_accept: ["pending"],
  customer_claim_balance: ["unpaid_balance"],
  owner_confirm_deposit: ["pending", "deposit_claimed"],
  owner_reject_deposit: ["deposit_claimed"],
  owner_mark_done: ["slot_locked"],
  owner_mark_paid: ["unpaid_balance"],
  owner_cancel: ["pending", "deposit_claimed", "slot_locked"],
};

/** The fields an action may change. Matches the columns owners are granted UPDATE on. */
export type QuotePatch = Partial<
  Pick<
    Quote,
    | "status"
    | "deposit_claimed_at"
    | "deposit_confirmed_at"
    | "balance_claimed_at"
    | "job_done_at"
    | "fully_paid_at"
    | "warranty_expiry"
    | "hold_until"
  >
>;

export type ActionResult =
  | { ok: true; from: QuoteStatus; patch: QuotePatch }
  | { ok: false; error: string };

type QuoteLike = Pick<Quote, "status" | "total_cents" | "deposit_cents" | "job_done_at">;

export interface ActionContext {
  actor: Actor;
  now?: Date;
  /** Needed when the action can complete a job: the quote's own warranty_days (migration 0008). */
  warrantyDays?: number;
}

/** Last day of the warranty, or null when the quote has none (0 days: a receipt only). */
function warrantyExpiry(jobDoneIso: string, days: number): string | null {
  return days > 0 ? addDaysToDateString(sgDateString(new Date(jobDoneIso)), days) : null;
}

export function applyQuoteAction(quote: QuoteLike, action: QuoteAction, ctx: ActionContext): ActionResult {
  if (ACTION_ACTOR[action] !== ctx.actor) {
    return { ok: false, error: "You are not allowed to do that." };
  }
  if (!ACTION_FROM[action].includes(quote.status)) {
    return { ok: false, error: "This quote has moved on. Refresh to see the latest status." };
  }

  const now = (ctx.now ?? new Date()).toISOString();
  const warrantyDays = ctx.warrantyDays ?? 90;
  const balance = balanceCents(quote.total_cents, quote.deposit_cents);
  let patch: QuotePatch;

  switch (action) {
    case "customer_claim_deposit":
      if (quote.deposit_cents <= 0) return { ok: false, error: "This quote has no deposit. Tap Accept instead." };
      patch = { status: "deposit_claimed", deposit_claimed_at: now };
      break;
    case "customer_accept":
      if (quote.deposit_cents > 0) return { ok: false, error: "Please pay the deposit to lock your slot." };
      patch = { status: "slot_locked", deposit_confirmed_at: now };
      break;
    case "customer_claim_balance":
      patch = { balance_claimed_at: now };
      break;
    case "owner_confirm_deposit":
      patch = { status: "slot_locked", deposit_confirmed_at: now };
      break;
    case "owner_reject_deposit":
      // "Not received": back to waiting for the deposit, with a fresh 24-hour hold (migration 0007).
      patch = { status: "pending", deposit_claimed_at: null, hold_until: new Date(Date.parse(now) + 24 * 60 * 60 * 1000).toISOString() };
      break;
    case "owner_mark_done":
      patch =
        balance > 0
          ? { status: "unpaid_balance", job_done_at: now }
          : { status: "completed", job_done_at: now, fully_paid_at: now, warranty_expiry: warrantyExpiry(now, warrantyDays) };
      break;
    case "owner_mark_paid": {
      const doneAt = quote.job_done_at ?? now;
      patch = { status: "completed", fully_paid_at: now, warranty_expiry: warrantyExpiry(doneAt, warrantyDays) };
      break;
    }
    case "owner_cancel":
      patch = { status: "cancelled" };
      break;
  }

  if (patch.status && patch.status !== quote.status && !canTransition(quote.status, patch.status)) {
    return { ok: false, error: "That status change is not allowed." };
  }
  return { ok: true, from: quote.status, patch };
}

/** Amount the customer still owes right now, for display and for the PayNow QR. */
export function amountDueCents(quote: Pick<Quote, "status" | "total_cents" | "deposit_cents">): number {
  switch (quote.status) {
    case "pending":
    case "deposit_claimed":
      return quote.deposit_cents;
    case "slot_locked":
    case "unpaid_balance":
      return balanceCents(quote.total_cents, quote.deposit_cents);
    default:
      return 0;
  }
}

/** Has the deposit been received (or waived)? */
export function depositPaid(quote: Pick<Quote, "status">): boolean {
  return quote.status === "slot_locked" || quote.status === "unpaid_balance" || quote.status === "completed";
}

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  pending: "Sent",
  deposit_claimed: "Awaiting confirmation",
  slot_locked: "Slot locked",
  unpaid_balance: "Unpaid balance",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Shown when a button was tapped on a card that no longer shows the job's real status. */
export const JOB_MOVED = "This job was just updated. Refresh to see the latest status.";

/**
 * Phase 8: a tap counts only for the status the card showed. Without this, "Not received" in one tab
 * (back to waiting) followed by "I got it, lock the slot" in an older tab would lock the slot,
 * because locking is also allowed from waiting. Null when the tap may go ahead, else the refusal.
 */
export function staleTapError(current: QuoteStatus, seen: unknown): string | null {
  if (seen === undefined || seen === null) return null;
  if (typeof seen !== "string" || !(QUOTE_STATUSES as readonly string[]).includes(seen)) return "Unknown action.";
  return seen === current ? null : JOB_MOVED;
}
