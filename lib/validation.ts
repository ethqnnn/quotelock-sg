/**
 * Input validation for forms. Pure functions so they can be unit tested and reused by the demo.
 */

import { parseDollarsToCents } from "./money";
import { normalizeSgPhone } from "./phone";
import { isLang } from "./i18n/langs";
import { isIsoDate, isSlotWindow, slotLabel } from "./slots";
import type { NewQuoteInput } from "./types";

export type FieldErrors = Record<string, string>;
export type Validated<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function validateNewQuote(input: Record<string, unknown>): Validated<NewQuoteInput> {
  const errors: FieldErrors = {};
  const customer_name = str(input.customer_name).slice(0, 80);
  const customer_phone = normalizeSgPhone(str(input.customer_phone));
  const service_scope = str(input.service_scope).slice(0, 300);
  // A structured slot (date + window) wins: its text is built here, so it never depends on what the
  // browser sent. Without one, the free-text slot is required, as before migration 0005.
  const slotDate = str(input.slot_date);
  const slotWindow = str(input.slot_window);
  const structured = isIsoDate(slotDate) && isSlotWindow(slotWindow) ? { date: slotDate, window: slotWindow } : null;
  const slotGiven = slotDate !== "" || slotWindow !== "";
  const proposed_slot = structured ? slotLabel(structured) : str(input.proposed_slot).slice(0, 120);
  const total_cents = parseDollarsToCents(str(input.total));
  const depositRaw = str(input.deposit);
  const deposit_cents = depositRaw === "" ? 0 : parseDollarsToCents(depositRaw);

  if (!customer_name) errors.customer_name = "Enter the customer's name.";
  if (!customer_phone) errors.customer_phone = "Enter an 8-digit SG number starting with 3, 6, 8 or 9.";
  if (!service_scope) errors.service_scope = "Pick a service or type one.";
  if (slotGiven && !structured) errors.proposed_slot = "Pick a day and a time.";
  else if (!proposed_slot) errors.proposed_slot = "Pick a day and a time.";
  if (total_cents === null || total_cents <= 0) errors.total = "Enter the total price, e.g. 120 or 120.50.";
  if (deposit_cents === null) errors.deposit = "Enter a deposit amount, or 0 for none.";
  else if (total_cents !== null && deposit_cents > total_cents) errors.deposit = "Deposit cannot be more than the total.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      customer_name,
      customer_phone: customer_phone!,
      service_scope,
      proposed_slot,
      slot_date: structured?.date ?? null,
      slot_window: structured?.window ?? null,
      customer_language: isLang(input.customer_language) ? input.customer_language : null,
      total_cents: total_cents!,
      deposit_cents: deposit_cents!,
    },
  };
}

/** Singapore UEN formats: 9 chars (businesses), 10 chars (local companies), 10 chars T/S/R (others). */
export function normalizeUen(input: string): string | null {
  const uen = input.replace(/\s+/g, "").toUpperCase();
  if (/^\d{8}[A-Z]$/.test(uen)) return uen;
  if (/^\d{9}[A-Z]$/.test(uen)) return uen;
  if (/^[TSR]\d{2}[A-Z]{2}\d{4}[A-Z]$/.test(uen)) return uen;
  return null;
}

export function validateHttpsUrl(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}
