/**
 * Business details, collected only when needed (redesign Phase 2).
 *
 * There is no setup wall: a new contractor lands on "Create your first quote". The only details
 * required are the ones a PayNow QR cannot be made without: a business or trading name and a PayNow
 * ID (mobile number or UEN). They are asked for in one short sheet the first time Send is pressed.
 * Everything else lives in Settings and is optional. Pure, so it is unit tested and used by both the
 * server (the real gate) and the browser (to show the sheet without a round trip).
 */
import { normalizeSgPhone } from "./phone";
import type { PayNowProxyType } from "./paynow";
import type { Profile } from "./types";
import { normalizeUen, type FieldErrors, type Validated } from "./validation";

type BasicsFields = Pick<Profile, "company_name" | "paynow_proxy_type" | "paynow_proxy_value">;

/** True when a quote can be sent: the customer page needs a payee name and a PayNow ID for the QR. */
export function hasBusinessBasics(p: Partial<BasicsFields> | null | undefined): boolean {
  return Boolean(p?.company_name?.trim() && (p.paynow_proxy_type === "uen" || p.paynow_proxy_type === "mobile") && p.paynow_proxy_value);
}

export interface BusinessBasics {
  company_name: string;
  paynow_proxy_type: PayNowProxyType;
  paynow_proxy_value: string;
}

/** The first-send sheet: business or trading name, and PayNow mobile number or UEN. Both required. */
export function validateBusinessBasics(input: Record<string, unknown>): Validated<BusinessBasics> {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const errors: FieldErrors = {};
  const company_name = str(input.company_name).replace(/\s+/g, " ").slice(0, 100);
  const type = str(input.paynow_proxy_type);
  const raw = str(input.paynow_proxy_value);

  if (!company_name) errors.company_name = "Enter your business or trading name. Customers see it on the quote.";

  let value: string | null = null;
  if (type === "mobile") {
    value = normalizeSgPhone(raw);
    if (!value) errors.paynow_proxy_value = "Enter the 8-digit mobile number registered with PayNow.";
  } else if (type === "uen") {
    value = normalizeUen(raw);
    if (!value) errors.paynow_proxy_value = "Enter the UEN registered with PayNow, e.g. 202234567K.";
  } else {
    errors.paynow_proxy_type = "Choose mobile number or UEN.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { company_name, paynow_proxy_type: type as PayNowProxyType, paynow_proxy_value: value! } };
}

/**
 * Extra profile fields implied by the sheet, filled only where the contractor has not set them:
 * a PayNow mobile is also their WhatsApp contact number for customers, and a PayNow UEN is their UEN.
 */
export function impliedFromBasics(
  basics: BusinessBasics,
  current: Pick<Profile, "uen" | "business_whatsapp">,
): { uen?: string; business_whatsapp?: string } {
  if (basics.paynow_proxy_type === "mobile" && !current.business_whatsapp) return { business_whatsapp: basics.paynow_proxy_value };
  if (basics.paynow_proxy_type === "uen" && !current.uen) return { uen: basics.paynow_proxy_value };
  return {};
}

export interface SettingsBusiness {
  company_name: string | null;
  uen: string | null;
  business_whatsapp: string | null;
  paynow_proxy_type: PayNowProxyType | null;
  paynow_proxy_value: string | null;
}

/**
 * Business fields in Settings. Every one is optional (sensible defaults, no setup wall), but anything
 * filled in must be valid. Leaving the PayNow ID empty with "UEN" chosen uses the UEN above.
 * Clearing the business name or PayNow ID simply brings the first-send sheet back.
 */
export function validateSettingsBusiness(input: Record<string, unknown>): Validated<SettingsBusiness> {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const errors: FieldErrors = {};
  const company_name = str(input.company_name).replace(/\s+/g, " ").slice(0, 100) || null;

  const uenRaw = str(input.uen);
  const uen = uenRaw ? normalizeUen(uenRaw) : null;
  if (uenRaw && !uen) errors.uen = "Enter a valid UEN, e.g. 202234567K or 53123456A, or leave it empty.";

  const waRaw = str(input.business_whatsapp);
  const business_whatsapp = waRaw ? normalizeSgPhone(waRaw) : null;
  if (waRaw && !business_whatsapp) errors.business_whatsapp = "Enter an 8-digit SG number, or leave it empty.";

  const type = str(input.paynow_proxy_type);
  const proxyRaw = str(input.paynow_proxy_value);
  let paynow_proxy_type: PayNowProxyType | null = null;
  let paynow_proxy_value: string | null = null;
  if (type === "uen") {
    const raw = proxyRaw || (uen ?? "");
    if (raw) {
      paynow_proxy_value = normalizeUen(raw);
      if (!paynow_proxy_value) errors.paynow_proxy_value = "Enter the UEN registered with PayNow.";
      else paynow_proxy_type = "uen";
    }
  } else if (type === "mobile") {
    if (proxyRaw) {
      paynow_proxy_value = normalizeSgPhone(proxyRaw);
      if (!paynow_proxy_value) errors.paynow_proxy_value = "Enter the mobile number registered with PayNow.";
      else paynow_proxy_type = "mobile";
    }
  } else if (type) {
    errors.paynow_proxy_type = "Choose UEN or mobile.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { company_name, uen, business_whatsapp, paynow_proxy_type, paynow_proxy_value } };
}
