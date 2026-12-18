export const SG_TZ = "Asia/Singapore";
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

const dateFmt = new Intl.DateTimeFormat("en-SG", {
  timeZone: SG_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("en-SG", {
  timeZone: SG_TZ,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const isoDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: SG_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  // A bare YYYY-MM-DD is a Singapore calendar date.
  return new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
}

/** "13 Dec 2026" */
export function formatSgDate(value: string | Date | null | undefined): string {
  return value ? dateFmt.format(toDate(value)) : "";
}

/** "13 Dec, 2:05 pm" */
export function formatSgDateTime(value: string | Date | null | undefined): string {
  return value ? dateTimeFmt.format(toDate(value)) : "";
}

/** YYYY-MM-DD of the given instant in Singapore time. */
export function sgDateString(d: Date): string {
  return isoDateFmt.format(d);
}

/** YYYYMMDD of the given instant in Singapore time (PayNow QR expiry format). */
export function sgCompactDate(d: Date): string {
  return sgDateString(d).replace(/-/g, "");
}

/** Add whole calendar days to a YYYY-MM-DD string. */
export function addDaysToDateString(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function hoursSince(iso: string, now: Date = new Date()): number {
  return (now.getTime() - new Date(iso).getTime()) / HOUR_MS;
}

/** "5m ago", "3h ago", "2d ago" */
export function relativeAge(iso: string, now: Date = new Date()): string {
  const h = hoursSince(iso, now);
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
  if (h < 24) return `${Math.floor(h)}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
