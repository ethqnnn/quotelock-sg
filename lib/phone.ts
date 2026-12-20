/**
 * Singapore phone numbers. Stored as "65XXXXXXXX" (no plus sign).
 * Valid local numbers are 8 digits starting with 3, 6, 8 or 9.
 */

const LOCAL_RE = /^[3689]\d{7}$/;

/** Keep digits only, and drop a +65 / 0065 country code when present. */
function toLocalDigits(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("0065")) digits = digits.slice(4);
  else if (digits.length === 10 && digits.startsWith("65")) digits = digits.slice(2);
  return digits;
}

export function isValidSgPhone(input: string | null | undefined): boolean {
  if (!input) return false;
  return LOCAL_RE.test(toLocalDigits(input));
}

/** Returns "65XXXXXXXX", or null if the input is not a valid Singapore number. */
export function normalizeSgPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const local = toLocalDigits(input);
  return LOCAL_RE.test(local) ? `65${local}` : null;
}

/** "6591234567" -> "+65 9123 4567" for display. */
export function formatSgPhoneDisplay(stored: string): string {
  const local = toLocalDigits(stored);
  if (local.length !== 8) return stored;
  return `+65 ${local.slice(0, 4)} ${local.slice(4)}`;
}

/**
 * "6591234567" -> "9123 ••67". For pages anyone with the link can open (the customer page and its
 * invoice): enough for the customer to recognise their number, not enough to call it.
 */
export function maskSgPhone(stored: string): string {
  const local = toLocalDigits(stored);
  if (local.length !== 8) return `••${local.slice(-2)}`;
  return `${local.slice(0, 4)} ••${local.slice(6)}`;
}

/** As-you-type formatting of a local number: "91234567" -> "9123 4567". */
export function formatSgPhoneInput(input: string): string {
  const local = toLocalDigits(input).slice(0, 8);
  return local.length > 4 ? `${local.slice(0, 4)} ${local.slice(4)}` : local;
}

/** 8-digit local part of a stored number. */
export function localPart(stored: string): string {
  return toLocalDigits(stored);
}

/** "+6591234567", the format PayNow mobile proxies use. */
export function toPayNowMobile(input: string): string | null {
  const n = normalizeSgPhone(input);
  return n ? `+${n}` : null;
}
