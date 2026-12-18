/**
 * "Add to calendar" for a booked slot: an iCalendar (.ics) file and a Google Calendar link. Pure, so
 * the customer page, its .ics route, the demo and tests share it. Times are Singapore time (UTC+8, no
 * daylight saving), written in UTC so every calendar app shows the right local time.
 */

import { isIsoDate, type Slot, type SlotWindow } from "./slots";

/** Start and end hours of each window, Singapore time (the same as the labels: 9am – 12pm …). */
export const WINDOW_HOURS: Record<SlotWindow, [number, number]> = { am: [9, 12], pm: [12, 15], eve: [15, 18] };
const SG_OFFSET_HOURS = 8;

/** The slot as UTC instants. */
export function slotTimes(slot: Slot): { start: Date; end: Date } {
  if (!isIsoDate(slot.date)) throw new Error("Bad slot date");
  const [y, m, d] = slot.date.split("-").map(Number);
  const [from, to] = WINDOW_HOURS[slot.window];
  return {
    start: new Date(Date.UTC(y, m - 1, d, from - SG_OFFSET_HOURS)),
    end: new Date(Date.UTC(y, m - 1, d, to - SG_OFFSET_HOURS)),
  };
}

/** 20261219T010000Z */
function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/** RFC 5545 text: backslash, semicolon, comma and newlines escaped. */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 bytes continue on the next line after a space (RFC 5545, 3.1), never splitting a character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + n > limit) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export interface CalendarEvent {
  /** Stable per quote, so adding it twice updates the same event. */
  uid: string;
  title: string;
  description: string;
  url: string;
  slot: Slot;
  now: Date;
}

export function buildIcs(e: CalendarEvent): string {
  const { start, end } = slotTimes(e.slot);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SlotLock SG//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${icsText(e.uid)}`,
    `DTSTAMP:${utcStamp(e.now)}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    `DESCRIPTION:${icsText(e.description)}`,
    `URL:${icsText(e.url)}`,
    // A reminder the evening before: one day before the window starts.
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(e.title)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function googleCalendarLink(e: Omit<CalendarEvent, "uid" | "now">): string {
  const { start, end } = slotTimes(e.slot);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${utcStamp(start)}/${utcStamp(end)}`,
    details: `${e.description}\n${e.url}`,
    ctz: "Asia/Singapore",
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** The booking as a calendar event, in the customer's language. Null without a structured slot. */
export function bookingEvent(
  q: { id: string; service_scope: string; slot_date: string | null; slot_window: SlotWindow | null; invoice_number: string | null },
  company: string,
  url: string,
  t: { calTitle: (job: string, company: string) => string; calDesc: (company: string, ref: string | null) => string },
  now: Date,
): CalendarEvent | null {
  if (!q.slot_date || !q.slot_window) return null;
  return {
    uid: `${q.id}@slotlocksg.com`,
    title: t.calTitle(q.service_scope, company),
    description: t.calDesc(company, q.invoice_number),
    url,
    slot: { date: q.slot_date, window: q.slot_window },
    now,
  };
}
