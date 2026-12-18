/**
 * Structured slots (migration 0005): a Singapore calendar date plus one of three windows. Display text
 * is always built from these two values, never parsed back out of text. Pure functions, shared by the
 * app, the demo and the customer page.
 */

import * as d from "./i18n/dates";
import type { Lang } from "./i18n/langs";
import { addDaysToDateString, sgDateString } from "./time";
import type { QuoteStatus } from "./types";

export const SLOT_WINDOWS = ["am", "pm", "eve"] as const;
export type SlotWindow = (typeof SLOT_WINDOWS)[number];

/** Window names and times in a language: English "Morning, 9am – 12pm", Chinese "上午, 9:00 – 12:00". */
export function windowInfo(w: SlotWindow, lang: Lang = "en"): { name: string; range: string; short: string } {
  return { name: d.windowName(w, lang), range: d.windowRange(w, lang), short: d.windowShort(w, lang) };
}

/** English window names and times (what proposed_slot is saved with). */
export const WINDOW_INFO: Record<SlotWindow, { name: string; range: string; short: string }> = {
  am: windowInfo("am"),
  pm: windowInfo("pm"),
  eve: windowInfo("eve"),
};

export interface Slot {
  date: string;
  window: SlotWindow;
}

export function isSlotWindow(v: unknown): v is SlotWindow {
  return typeof v === "string" && (SLOT_WINDOWS as readonly string[]).includes(v);
}

/** A real calendar date written YYYY-MM-DD (rejects 2026-02-30). */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** "2026-12-17.am": used for React keys, URLs (?slot=) and board lookups. */
export function slotKey(s: Slot): string {
  return `${s.date}.${s.window}`;
}

export function parseSlotKey(v: unknown): Slot | null {
  if (typeof v !== "string") return null;
  const [date, window] = v.split(".");
  return isIsoDate(date) && isSlotWindow(window) ? { date, window } : null;
}

function utc(date: string): Date {
  const [y, m, dd] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd));
}

/** "Thu" (or "周四", "Kha", "வியா") */
export function weekdayShort(date: string, lang: Lang = "en"): string {
  return d.weekdayShort(date, lang);
}

/** "17" */
export function dayOfMonth(date: string): string {
  return String(utc(date).getUTCDate());
}

/** "Thu 17 Dec" (or "12月17日（周四）", "Khamis 17 Dis") */
export function dayLabel(date: string, lang: Lang = "en"): string {
  return d.dayLabel(date, lang);
}

/** "Thu 17 Dec, 9am – 12pm". The English form is what is saved in proposed_slot, for the invoice and the export. */
export function slotLabel(s: Slot, lang: Lang = "en"): string {
  return d.slotText(s.date, s.window, lang);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

/**
 * The days on the board: the next `count` working days starting tomorrow (Singapore time). Sundays are
 * skipped, as most aircon contractors do not work them.
 */
export function boardDays(now: Date, count = 5): string[] {
  const days: string[] = [];
  let d = sgDateString(now);
  while (days.length < count) {
    d = addDaysToDateString(d, 1);
    if (utc(d).getUTCDay() !== 0) days.push(d);
  }
  return days;
}

export type CellState = "locked" | "held" | "open";

/**
 * How a quote shows on the board. Held: sent, waiting for the deposit or for the contractor to check
 * it. Locked: deposit in (or the job is done). Cancelled quotes free the slot.
 */
export function slotStateForStatus(status: QuoteStatus): Exclude<CellState, "open"> | null {
  switch (status) {
    case "pending":
    case "deposit_claimed":
      return "held";
    case "slot_locked":
    case "unpaid_balance":
    case "completed":
      return "locked";
    case "cancelled":
      return null;
  }
}

export interface SlotFields {
  slot_date: string | null;
  slot_window: SlotWindow | null;
}

export function quoteSlot(q: Partial<SlotFields>): Slot | null {
  return q.slot_date && isIsoDate(q.slot_date) && isSlotWindow(q.slot_window) ? { date: q.slot_date, window: q.slot_window } : null;
}

/** The slot as people read it: built from the structured slot, or the old free text for older quotes. */
export function quoteSlotText(q: Partial<SlotFields> & { proposed_slot: string }, lang: Lang = "en"): string {
  const s = quoteSlot(q);
  return s ? slotLabel(s, lang) : q.proposed_slot;
}

export interface Booking<Q> {
  quote: Q;
  state: Exclude<CellState, "open">;
}

/** The fields the hold rule reads. `hold_until` is missing on quotes from before migration 0007. */
export interface HoldFields {
  status: QuoteStatus;
  hold_until?: string | null;
}

/**
 * THE rule for "this quote has the slot": the same test `reslot_quote` runs in the database
 * (supabase/migrations/0007_proof_hold_reslot.sql), checked against it in tests/step-d.test.ts.
 * - deposit claimed, locked, job done or paid: always
 * - pending: while its 24-hour hold lasts; a quote with no hold_until (sent before 0007) keeps it
 * - cancelled: never
 */
export function holdsSlot(q: HoldFields, now: Date): boolean {
  switch (q.status) {
    case "deposit_claimed":
    case "slot_locked":
    case "unpaid_balance":
    case "completed":
      return true;
    case "pending":
      return !q.hold_until || new Date(q.hold_until).getTime() > now.getTime();
    case "cancelled":
      return false;
  }
}

/** A pending quote whose hold has passed: its slot shows as open again, the quote stays in the list. */
export function holdExpired(q: HoldFields, now: Date): boolean {
  return q.status === "pending" && Boolean(q.hold_until) && new Date(q.hold_until!).getTime() <= now.getTime();
}

/** Slots (by slotKey) that some quote holds or has locked. `exceptId` leaves one quote out. */
export function takenSlots(quotes: (SlotFields & HoldFields & { id: string })[], now: Date, exceptId?: string): Set<string> {
  const out = new Set<string>();
  for (const q of quotes) {
    const s = quoteSlot(q);
    if (s && q.id !== exceptId && holdsSlot(q, now)) out.add(slotKey(s));
  }
  return out;
}

/**
 * Quotes placed on board cells, by slotKey. Only quotes that hold their slot (holdsSlot) take a cell,
 * so an expired hold shows as open. When two quotes share a slot, the locked one wins; between two of
 * the same state, the one sent first.
 */
export function boardBookings<Q extends SlotFields & HoldFields & { sent_at: string }>(quotes: Q[], days: string[], now: Date): Map<string, Booking<Q>> {
  const wanted = new Set(days);
  const out = new Map<string, Booking<Q>>();
  for (const q of quotes) {
    const s = quoteSlot(q);
    const state = slotStateForStatus(q.status);
    if (!s || !state || !wanted.has(s.date) || !holdsSlot(q, now)) continue;
    const key = slotKey(s);
    const prev = out.get(key);
    const better =
      !prev ||
      (state === "locked" && prev.state === "held") ||
      (state === prev.state && new Date(q.sent_at).getTime() < new Date(prev.quote.sent_at).getTime());
    if (better) out.set(key, { quote: q, state });
  }
  return out;
}

/** Open slots on the next `count` board days, for the customer's "Pick another time". */
export function openSlots(taken: Set<string>, now: Date, count = 10): Slot[] {
  const out: Slot[] = [];
  for (const date of boardDays(now, count)) for (const window of SLOT_WINDOWS) if (!taken.has(slotKey({ date, window }))) out.push({ date, window });
  return out;
}
