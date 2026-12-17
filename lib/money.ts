/**
 * Money helpers. All amounts are integer cents. Never use floating point for money.
 */

export const MONEY_MAX_CENTS = 10_000_000; // S$100,000 sanity cap
export const DEFAULT_DEPOSIT_CENTS = 3000;

/**
 * Parse a user-entered dollar amount ("120", "120.5", "S$1,200.50") into integer cents.
 * Returns null for anything that is not a valid non-negative amount with at most 2 decimals.
 */
export function parseDollarsToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input)
    .trim()
    .replace(/^S\$/i, "")
    .replace(/^\$/, "")
    .replace(/,/g, "")
    .trim();
  if (raw === "") return null;
  const match = /^(\d{1,7})(?:\.(\d{0,2}))?$/.exec(raw);
  if (!match) return null;
  const dollars = Number(match[1]);
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = dollars * 100 + Number(fraction);
  if (!Number.isSafeInteger(cents) || cents > MONEY_MAX_CENTS) return null;
  return cents;
}

/** Plain decimal string with 2 places, no currency symbol or commas: 123450 -> "1234.50". */
export function centsToDecimalString(cents: number): string {
  const whole = Math.trunc(cents);
  const abs = Math.abs(whole);
  return `${whole < 0 ? "-" : ""}${Math.floor(abs / 100)}.${(abs % 100).toString().padStart(2, "0")}`;
}

/** "S$1,234.50". Always 2 decimals. */
export function formatSGD(cents: number): string {
  const whole = Math.trunc(cents);
  const abs = Math.abs(whole);
  const dollars = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${whole < 0 ? "-" : ""}S$${dollars}.${(abs % 100).toString().padStart(2, "0")}`;
}

/** "S$240" for whole dollars, "S$240.50" otherwise. What the app and messages show. */
export function formatMoney(cents: number): string {
  const full = formatSGD(cents);
  return full.endsWith(".00") ? full.slice(0, -3) : full;
}

/** Short form for inputs: 3000 -> "30", 3050 -> "30.50". */
export function centsToInputString(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : centsToDecimalString(cents);
}

export function sumCents(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}

export function balanceCents(totalCents: number, depositCents: number): number {
  return Math.max(0, totalCents - depositCents);
}
