/**
 * Input validation for forms. Pure functions so they can be unit tested and reused by the demo.
 */

import { parseDollarsToCents } from "./money";
import { normalizeSgPhone } from "./phone";
import type { PayNowProxyType } from "./paynow";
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
  const proposed_slot = str(input.proposed_slot).slice(0, 120);
  const total_cents = parseDollarsToCents(str(input.total));
  const depositRaw = str(input.deposit);
  const deposit_cents = depositRaw === "" ? 0 : parseDollarsToCents(depositRaw);

  if (!customer_name) errors.customer_name = "Enter the customer's name.";
  if (!customer_phone) errors.customer_phone = "Enter an 8-digit SG number starting with 3, 6, 8 or 9.";
  if (!service_scope) errors.service_scope = "Pick a service or type one.";
  if (!proposed_slot) errors.proposed_slot = "Enter the proposed slot.";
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

export interface OnboardingInput {
  company_name: string;
  uen: string;
  business_whatsapp: string;
  paynow_proxy_type: PayNowProxyType;
  paynow_proxy_value: string;
}

export function validateOnboarding(input: Record<string, unknown>): Validated<OnboardingInput> {
  const errors: FieldErrors = {};
  const company_name = str(input.company_name).slice(0, 100);
  const uen = normalizeUen(str(input.uen));
  const business_whatsapp = normalizeSgPhone(str(input.business_whatsapp));
  const type = str(input.paynow_proxy_type);
  const rawProxy = str(input.paynow_proxy_value);

  if (!company_name) errors.company_name = "Enter your company name.";
  if (!uen) errors.uen = "Enter a valid UEN, e.g. 202234567K or 53123456A.";
  if (!business_whatsapp) errors.business_whatsapp = "Enter your 8-digit business WhatsApp number.";

  let paynow_proxy_value: string | null = null;
  if (type !== "uen" && type !== "mobile") {
    errors.paynow_proxy_type = "Choose UEN or mobile.";
  } else if (type === "uen") {
    paynow_proxy_value = normalizeUen(rawProxy || str(input.uen));
    if (!paynow_proxy_value) errors.paynow_proxy_value = "Enter the UEN registered with PayNow.";
  } else {
    paynow_proxy_value = normalizeSgPhone(rawProxy);
    if (!paynow_proxy_value) errors.paynow_proxy_value = "Enter the mobile number registered with PayNow.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      company_name,
      uen: uen!,
      business_whatsapp: business_whatsapp!,
      paynow_proxy_type: type as PayNowProxyType,
      paynow_proxy_value: paynow_proxy_value!,
    },
  };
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
