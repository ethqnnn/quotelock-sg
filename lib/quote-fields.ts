/**
 * Fills the columns a quote row may not have: rows from a database without migrations 0005 to 0009,
 * and demo quotes saved in the browser before them. Pure; shared by the server and the demo.
 */

import { toLang } from "./i18n/langs";
import { isSlotWindow } from "./slots";
import type { Quote } from "./types";

/** The database default for profiles.default_warranty_days (0001). */
export const DEFAULT_WARRANTY_DAYS = 90;

export function normalizeQuote(q: Quote): Quote {
  const raw = q as Partial<Quote>;
  return {
    ...q,
    slot_date: raw.slot_date ?? null,
    slot_window: raw.slot_window ?? null,
    customer_language: toLang(raw.customer_language),
    hold_until: raw.hold_until ?? null,
    proof_path: raw.proof_path ?? null,
    proof_uploaded_at: raw.proof_uploaded_at ?? null,
    proof_count: raw.proof_count ?? 0,
    prev_slot_date: raw.prev_slot_date ?? null,
    prev_slot_window: isSlotWindow(raw.prev_slot_window) ? raw.prev_slot_window : null,
    prev_proposed_slot: raw.prev_proposed_slot ?? null,
    moved_at: raw.moved_at ?? null,
    move_count: raw.move_count ?? 0,
    warranty_days: typeof raw.warranty_days === "number" ? raw.warranty_days : DEFAULT_WARRANTY_DAYS,
    service_reminded_at: raw.service_reminded_at ?? null,
  };
}
