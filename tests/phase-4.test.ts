import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PayNowQr } from "@/components/customer/paynow-qr";
import { I18nProvider } from "@/components/i18n/provider";
import { bookingEvent, buildIcs, foldLine, googleCalendarLink, icsText, slotTimes } from "@/lib/calendar";
import { dict } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";

const LANGS: Lang[] = ["en", "zh", "ms", "ta"];
const now = new Date("2026-12-18T04:00:00Z");

describe("Phase 4: calendar", () => {
  it("puts each window at the right Singapore time, written in UTC", () => {
    const am = slotTimes({ date: "2026-12-19", window: "am" });
    expect(am.start.toISOString()).toBe("2026-12-19T01:00:00.000Z"); // 9am SGT
    expect(am.end.toISOString()).toBe("2026-12-19T04:00:00.000Z"); // 12pm
    const pm = slotTimes({ date: "2026-12-19", window: "pm" });
    expect(pm.start.toISOString()).toBe("2026-12-19T04:00:00.000Z");
    expect(pm.end.toISOString()).toBe("2026-12-19T07:00:00.000Z");
    const eve = slotTimes({ date: "2027-01-01", window: "eve" });
    expect(eve.start.toISOString()).toBe("2027-01-01T07:00:00.000Z"); // 3pm
    expect(eve.end.toISOString()).toBe("2027-01-01T10:00:00.000Z"); // 6pm
    expect(() => slotTimes({ date: "19-12-2026", window: "am" })).toThrow();
  });

  it("builds a valid .ics with escaped text, CRLF and folded lines", () => {
    const ics = buildIcs({
      uid: "abc@slotlocksg.com",
      title: "Chemical wash, 2 units; Apex",
      description: "Line one\nLine two \\ end",
      url: "https://example.com/q/abc",
      slot: { date: "2026-12-19", window: "pm" },
      now,
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261219T040000Z\r\n");
    expect(ics).toContain("DTEND:20261219T070000Z\r\n");
    expect(ics).toContain("DTSTAMP:20261218T040000Z\r\n");
    expect(ics).toContain("SUMMARY:Chemical wash\\, 2 units\\; Apex\r\n");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two \\\\ end\r\n");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("folds long Chinese and Tamil lines without splitting a character", () => {
    const long = "SUMMARY:" + "化学清洗".repeat(12) + "தமிழ்".repeat(8);
    const folded = foldLine(long);
    const parts = folded.split("\r\n ");
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p, i) => new TextEncoder().encode(p).length <= (i === 0 ? 75 : 74))).toBe(true);
    expect(parts.join("")).toBe(long);
    expect(folded).not.toContain("\uFFFD");
  });

  it("makes a Google Calendar link with the same times", () => {
    const link = new URL(googleCalendarLink({ title: "General service with Apex", description: "Booked", url: "https://x/q/1", slot: { date: "2026-12-19", window: "am" } }));
    expect(link.hostname).toBe("calendar.google.com");
    expect(link.searchParams.get("dates")).toBe("20261219T010000Z/20261219T040000Z");
    expect(link.searchParams.get("ctz")).toBe("Asia/Singapore");
    expect(link.searchParams.get("details")).toContain("https://x/q/1");
  });

  it("builds the booking event in each language, and none without a slot", () => {
    const q = { id: "q1", service_scope: "化学清洗 × 2", slot_date: "2026-12-19", slot_window: "pm" as const, invoice_number: "INV-00010" };
    for (const l of LANGS) {
      const e = bookingEvent(q, "Apex Aircon", "https://x/q/q1", dict(l).customer, now)!;
      expect(e.title).toContain("Apex Aircon");
      expect(e.title).toContain("化学清洗");
      expect(e.description).toContain("INV-00010");
      expect(e.uid).toBe("q1@slotlocksg.com");
    }
    expect(bookingEvent({ ...q, slot_date: null }, "A", "u", dict("en").customer, now)).toBeNull();
  });
});

function renderQr(lang: Lang, proxyType: "mobile" | "uen", proxyValue: string) {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { initial: lang } as Parameters<typeof I18nProvider>[0],
      createElement(PayNowQr, { proxyType, proxyValue, amountCents: 3600, merchantName: "Apex Aircon", reference: "INV-00010", nowMs: now.getTime() }),
    ),
  );
}

describe("Phase 4: paying on the same phone", () => {
  it("mobile PayNow: shows and copies 8 local digits, never mentions a UEN", () => {
    for (const l of LANGS) {
      const html = renderQr(l, "mobile", "+6591234567");
      expect(html).toContain("9123 4567");
      expect(html).not.toMatch(/UEN/);
      expect(html).toContain(dict(l).customer.payTo);
    }
  });

  it("UEN PayNow: labelled as a UEN", () => {
    for (const l of LANGS) {
      const html = renderQr(l, "uen", "201912345a");
      expect(html).toContain("201912345A");
      expect(html).toContain(dict(l).customer.payToUen.replace(/&/g, "&amp;"));
    }
  });

  it("the manual step asks for the exact amount and the reference, each with a copy button", () => {
    for (const l of LANGS) {
      const c = dict(l).customer;
      const step = c.step2("S$36", "INV-00010", "Apex Aircon");
      expect(step).toContain("S$36");
      expect(step).toContain("INV-00010");
      expect(step).toContain("Apex Aircon");
      expect(c.step2("S$36", null, "Apex")).not.toContain("null");
      expect(c.step3("S$36")).toContain("S$36");
      const html = renderQr(l, "mobile", "+6591234567");
      expect(html).toContain(`aria-label="${c.copyWhat(c.amountWord)}"`);
      expect(html).toContain(`aria-label="${c.copyWhat(c.referenceWord)}"`);
      expect(html).toContain(`aria-label="${c.copyWhat(c.paynowNumber)}"`);
      expect(html).toContain(c.saveQr);
    }
  });

  it("no step or Phase 4 string mentions a UEN", () => {
    for (const l of LANGS) {
      const c = dict(l).customer;
      const texts = [c.stepsTitle, c.step1, c.step2("S$1", "INV-1", "A"), c.step3("S$1"), c.saveQr, c.reassure("A"), c.payTo];
      for (const t of texts) expect(t).not.toMatch(/UEN/);
    }
  });
});
