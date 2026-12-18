/**
 * Service presets (the chips on the quote form) and the default deposit. Pure, so the quote form,
 * Settings, the demo and tests all share the same rules. Money is integer cents throughout.
 */
import type { Lang } from "./i18n/langs";
import { centsToInputString, parseDollarsToCents } from "./money";
import type { FieldErrors, Validated } from "./validation";

export interface ServicePreset {
  name: string;
  /** Default price per unit in cents. 0 means "price on quote" (the form leaves the price empty). */
  price_cents: number;
}

/** Must match the column default in supabase/migrations/0004_quote_defaults.sql (tested). */
export const DEFAULT_PRESETS: readonly ServicePreset[] = [
  { name: "General service", price_cents: 3000 },
  { name: "Chemical wash", price_cents: 8000 },
  { name: "Chemical overhaul", price_cents: 15000 },
  { name: "Gas top-up", price_cents: 6000 },
  { name: "Installation", price_cents: 0 },
  { name: "Troubleshooting", price_cents: 5000 },
];

export const DEFAULT_DEPOSIT_PERCENT = 30;
export const MAX_PRESETS = 12;
export const MAX_PRESET_NAME = 40;
export const MAX_PRICE_CENTS = 10_000_000;

function isPreset(v: unknown): v is ServicePreset {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.name === "string" &&
    p.name.trim().length > 0 &&
    p.name.length <= MAX_PRESET_NAME &&
    Number.isInteger(p.price_cents) &&
    (p.price_cents as number) >= 0 &&
    (p.price_cents as number) <= MAX_PRICE_CENTS
  );
}

/** Reads stored presets defensively: anything malformed is dropped; nothing usable gives the defaults. */
export function parsePresets(value: unknown): ServicePreset[] {
  const list = Array.isArray(value) ? value.filter(isPreset).slice(0, MAX_PRESETS) : [];
  return list.length ? list.map((p) => ({ name: p.name.trim(), price_cents: p.price_cents })) : DEFAULT_PRESETS.map((p) => ({ ...p }));
}

export function clampPercent(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_DEPOSIT_PERCENT;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/**
 * Deposit for a price at a percent, rounded to the nearest whole dollar (friendlier to pay and to
 * read on WhatsApp), never more than the price. Integer maths only.
 */
export function depositForPercent(totalCents: number, percent: number): number {
  if (!Number.isInteger(totalCents) || totalCents <= 0) return 0;
  const pct = clampPercent(percent);
  const dollars = Math.round((totalCents * pct) / 10_000);
  return Math.min(dollars * 100, totalCents);
}

/** Settings form: one row per preset, prices typed in dollars. */
export function validatePresets(rows: { name: string; price: string }[]): Validated<ServicePreset[]> {
  const errors: FieldErrors = {};
  const out: ServicePreset[] = [];
  rows.forEach((row, i) => {
    const name = row.name.trim().replace(/\s+/g, " ");
    const priceRaw = row.price.trim();
    if (!name && !priceRaw) return; // blank row: ignored
    if (!name) errors[`preset_${i}`] = "Give this service a name.";
    else if (name.length > MAX_PRESET_NAME) errors[`preset_${i}`] = `Keep the name under ${MAX_PRESET_NAME} characters.`;
    const cents = priceRaw === "" ? 0 : parseDollarsToCents(priceRaw);
    if (cents === null || cents < 0 || cents > MAX_PRICE_CENTS) errors[`preset_${i}`] = "Enter a price like 80 or 80.50, or leave it empty.";
    if (!errors[`preset_${i}`]) out.push({ name, price_cents: cents! });
  });
  if (!out.length && !Object.keys(errors).length) errors.presets = "Add at least one service.";
  if (out.length > MAX_PRESETS) errors.presets = `Up to ${MAX_PRESETS} services.`;
  const names = out.map((p) => p.name.toLowerCase());
  if (new Set(names).size !== names.length) errors.presets = "Each service needs a different name.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
}

/**
 * A whole price list edited from New quote (rename, change the price, remove, add): the same rules as
 * Settings, on stored objects. Returns the cleaned list, or the first problem in English.
 */
export function checkPresetList(list: unknown): { ok: true; value: ServicePreset[] } | { ok: false; message: string } {
  if (!Array.isArray(list) || list.length > MAX_PRESETS) return { ok: false, message: `Up to ${MAX_PRESETS} services.` };
  const rows = list.map((p) => {
    const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
    const cents = Number(o.price_cents);
    return { name: String(o.name ?? ""), price: Number.isInteger(cents) && cents >= 0 ? centsToInputString(cents) : "x" };
  });
  const v = validatePresets(rows);
  if (!v.ok) return { ok: false, message: Object.values(v.errors)[0] ?? "Check the price list." };
  if (v.value.length !== list.length) return { ok: false, message: "Give this service a name." };
  return { ok: true, value: v.value };
}

export const MAX_UNITS = 50;

/** Units on one quote: a whole number from 1 to MAX_UNITS. */
export function clampUnits(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(MAX_UNITS, Math.max(1, n)) : 1;
}

/**
 * The job line: "3 × Chemical wash", or just the service for one unit. Saved as the quote's service.
 * (Chinese puts the count after the service; that comes with the translations in Step B.)
 */
export function jobText(service: string, units: number, lang: Lang = "en"): string {
  const name = service.trim().replace(/\s+/g, " ");
  if (!name) return "";
  const n = clampUnits(units);
  if (n <= 1) return name;
  // Chinese puts the count after the service ("化学清洗 × 3"); the others put it first.
  return lang === "zh" ? `${name} × ${n}` : `${n} × ${name}`;
}

/** Price for all units, in cents, or null when the unit price is missing or invalid. */
export function totalForUnits(unitCents: number | null, units: number): number | null {
  if (unitCents === null || !Number.isInteger(unitCents) || unitCents <= 0) return null;
  const t = unitCents * clampUnits(units);
  return t <= MAX_PRICE_CENTS ? t : null;
}
