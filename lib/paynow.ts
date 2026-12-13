/**
 * SGQR / PayNow payload generator (EMVCo merchant-presented QR).
 *
 * Every data object is ID (2 chars) + LENGTH (2 digits) + VALUE.
 * The CRC (tag 63) is CRC16-CCITT (poly 0x1021, init 0xFFFF, no reflection, no final XOR)
 * computed over the whole payload including the "6304" prefix of the CRC field itself.
 *
 * IMPORTANT: before launch, scan generated codes with at least three real Singapore banking apps.
 */

import { centsToDecimalString } from "./money";
import { normalizeSgPhone } from "./phone";
import { sgCompactDate } from "./time";

export type PayNowProxyType = "uen" | "mobile";

export interface PayNowOptions {
  proxyType: PayNowProxyType;
  /** UEN (any case) or a Singapore mobile number in any common format. */
  proxyValue: string;
  /** Amount in integer cents. Must be > 0. */
  amountCents: number;
  merchantName: string;
  /** Bill reference shown in the payer's banking app (e.g. invoice number). Max 25 chars. */
  reference?: string;
  /** Whether the payer may edit the amount. Defaults to false. */
  editable?: boolean;
  /** Expiry date as YYYYMMDD, or a Date. Defaults to 30 days from `now`. Pass null to omit. */
  expiry?: string | Date | null;
  now?: Date;
}

export const PAYNOW_DEFAULT_EXPIRY_DAYS = 30;

/** Format one EMV data object. Throws if the value is too long for a 2-digit length. */
export function tlv(id: string, value: string): string {
  if (!/^\d{2}$/.test(id)) throw new Error(`Invalid EMV tag id: ${id}`);
  if (value.length > 99) throw new Error(`EMV value for tag ${id} is longer than 99 chars`);
  return `${id}${value.length.toString().padStart(2, "0")}${value}`;
}

/** CRC16-CCITT (FALSE variant). Returns 4 uppercase hex characters. */
export function crc16ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Keep printable ASCII only (banking apps choke on emoji and smart quotes). */
function sanitize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeMerchantName(name: string): string {
  const clean = sanitize(name).slice(0, 25).trim();
  return clean || "NA";
}

export function sanitizeReference(ref: string): string {
  return sanitize(ref).replace(/[^A-Za-z0-9-]/g, "").slice(0, 25);
}

export function normalizeProxy(type: PayNowProxyType, value: string): string {
  if (type === "uen") {
    const uen = value.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{8,12}$/.test(uen)) throw new Error("Invalid UEN for PayNow");
    return uen;
  }
  const mobile = normalizeSgPhone(value);
  if (!mobile) throw new Error("Invalid Singapore mobile number for PayNow");
  return `+${mobile}`;
}

function expiryString(expiry: PayNowOptions["expiry"], now: Date): string | null {
  if (expiry === null) return null;
  if (expiry === undefined) {
    return sgCompactDate(new Date(now.getTime() + PAYNOW_DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000));
  }
  if (expiry instanceof Date) return sgCompactDate(expiry);
  if (!/^\d{8}$/.test(expiry)) throw new Error("PayNow expiry must be YYYYMMDD");
  return expiry;
}

export function buildPayNowPayload(opts: PayNowOptions): string {
  if (!Number.isInteger(opts.amountCents) || opts.amountCents <= 0) {
    throw new Error("PayNow amount must be a positive whole number of cents");
  }
  const now = opts.now ?? new Date();
  const expiry = expiryString(opts.expiry, now);

  const merchantAccount =
    tlv("00", "SG.PAYNOW") +
    tlv("01", opts.proxyType === "uen" ? "2" : "0") +
    tlv("02", normalizeProxy(opts.proxyType, opts.proxyValue)) +
    tlv("03", opts.editable ? "1" : "0") +
    (expiry ? tlv("04", expiry) : "");

  const reference = opts.reference ? sanitizeReference(opts.reference) : "";

  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("26", merchantAccount) +
    tlv("52", "0000") +
    tlv("53", "702") +
    tlv("54", centsToDecimalString(opts.amountCents)) +
    tlv("58", "SG") +
    tlv("59", sanitizeMerchantName(opts.merchantName)) +
    tlv("60", "Singapore") +
    (reference ? tlv("62", tlv("01", reference)) : "") +
    "6304";

  return body + crc16ccitt(body);
}

/** Parse a payload back into top-level tags. Used by tests and for debugging. */
export function parseTlv(payload: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || Number.isNaN(len)) throw new Error(`Malformed TLV at ${i}`);
    out[id] = payload.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

/** Verify the CRC of a complete payload. */
export function isPayNowCrcValid(payload: string): boolean {
  if (payload.length < 8) return false;
  const body = payload.slice(0, -4);
  if (!body.endsWith("6304")) return false;
  return crc16ccitt(body) === payload.slice(-4);
}
