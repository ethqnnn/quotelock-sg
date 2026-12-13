import { describe, expect, it } from "vitest";
import { gstBreakdown, gstFromInclusive } from "@/lib/gst";
import { balanceCents, centsToDecimalString, centsToInputString, formatSGD, parseDollarsToCents, sumCents } from "@/lib/money";
import { computeKpis } from "@/lib/pipeline";
import type { Quote } from "@/lib/types";

describe("parseDollarsToCents", () => {
  it.each([
    ["120", 12000],
    ["120.5", 12050],
    ["120.50", 12050],
    ["0.1", 10],
    ["0.29", 29],
    ["19.99", 1999],
    ["S$1,200.50", 120050],
    ["$45", 4500],
    ["  30 ", 3000],
    ["0", 0],
    ["1.", 100],
  ])("%s -> %i", (input, cents) => {
    expect(parseDollarsToCents(input)).toBe(cents);
  });

  it.each(["", "abc", "-5", "1.234", "1e3", "12,34.5.6", "100001"])("rejects %j", (input) => {
    expect(parseDollarsToCents(input)).toBeNull();
  });

  it("avoids floating point errors that naive parsing would cause", () => {
    // parseFloat("0.29") * 100 === 28.999999999999996
    expect(parseDollarsToCents("0.29")).toBe(29);
    expect(parseDollarsToCents("1.15")).toBe(115);
    expect(parseDollarsToCents("4.35")).toBe(435);
  });
});

describe("formatting", () => {
  it("formats SGD with commas and 2 decimals", () => {
    expect(formatSGD(0)).toBe("S$0.00");
    expect(formatSGD(5)).toBe("S$0.05");
    expect(formatSGD(3000)).toBe("S$30.00");
    expect(formatSGD(123456789)).toBe("S$1,234,567.89");
    expect(formatSGD(-1050)).toBe("-S$10.50");
  });
  it("formats decimals and inputs", () => {
    expect(centsToDecimalString(1)).toBe("0.01");
    expect(centsToDecimalString(100000)).toBe("1000.00");
    expect(centsToInputString(3000)).toBe("30");
    expect(centsToInputString(3050)).toBe("30.50");
  });
});

describe("cents arithmetic", () => {
  it("sums exactly where floats would drift", () => {
    const tenCents = Array.from({ length: 10 }, () => 10);
    expect(sumCents(tenCents)).toBe(100);
    expect(sumCents([10, 20])).toBe(30); // 0.1 + 0.2 !== 0.3 in floats
  });
  it("never returns a negative balance", () => {
    expect(balanceCents(18000, 3000)).toBe(15000);
    expect(balanceCents(3000, 3000)).toBe(0);
    expect(balanceCents(1000, 3000)).toBe(0);
  });
});

describe("GST (9%, prices inclusive)", () => {
  it("computes the GST component of an inclusive price", () => {
    expect(gstFromInclusive(10900)).toBe(900); // S$109.00 -> S$9.00 GST
    expect(gstFromInclusive(18000)).toBe(1486); // 180 * 9 / 109 = 14.862...
    expect(gstFromInclusive(100)).toBe(8); // 0.0825.. -> 0.08
    expect(gstFromInclusive(0)).toBe(0);
  });
  it("rounds to the nearest cent", () => {
    // total * 9 / 109 is never exactly x.5 for integer totals, so a float reference is safe here.
    for (let t = 1; t <= 50000; t += 7) {
      expect(gstFromInclusive(t)).toBe(Math.round((t * 9) / 109));
    }
  });
  it("net plus GST always equals the total", () => {
    for (const t of [1, 99, 3000, 18000, 123457, 9999999]) {
      const b = gstBreakdown(t);
      expect(b.netCents + b.gstCents).toBe(t);
      expect(b.ratePercent).toBe(9);
    }
  });
});

describe("computeKpis", () => {
  const now = new Date("2026-12-13T04:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const q = (status: Quote["status"], total: number, deposit: number, sentHoursAgo: number) => ({
    status,
    total_cents: total,
    deposit_cents: deposit,
    sent_at: hoursAgo(sentHoursAgo),
  });

  it("sums each bucket in cents", () => {
    const kpis = computeKpis(
      [
        q("pending", 12000, 3000, 30), // ghosted
        q("pending", 8050, 3000, 50), // ghosted (red)
        q("pending", 9000, 3000, 2), // fresh, not counted
        q("deposit_claimed", 15000, 3000, 30), // awaiting, not ghosted
        q("slot_locked", 20000, 5000, 72), // deposit collected
        q("unpaid_balance", 18000, 3000, 72), // 150 owed, 30 collected
        q("completed", 10010, 0, 100), // fully collected
        q("cancelled", 99999, 0, 100), // ignored
      ],
      now,
    );
    expect(kpis.moneyLeftCents).toBe(20050);
    expect(kpis.unpaidCents).toBe(15000);
    expect(kpis.lockedCollectedCents).toBe(5000 + 3000 + 10010);
  });

  it("treats quotes as older when the demo time offset is applied", () => {
    const kpis = computeKpis([q("pending", 12000, 3000, 2)], now, 30 * 3600_000);
    expect(kpis.moneyLeftCents).toBe(12000);
  });
});
