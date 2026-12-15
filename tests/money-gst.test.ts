import { describe, expect, it } from "vitest";
import { gstBreakdown, gstFromInclusive } from "@/lib/gst";
import { balanceCents, centsToDecimalString, centsToInputString, formatSGD, parseDollarsToCents, sumCents } from "@/lib/money";
import { groupFromParam, groupQuotes, moneySummary, OVERDUE_DAYS, quoteGroup } from "@/lib/pipeline";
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

describe("quote groups (Quotes screen)", () => {
  const now = new Date("2026-12-13T04:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  let n = 0;
  const q = (status: Quote["status"], sentHoursAgo: number, extra: Partial<Quote> = {}) => ({
    id: `q${n++}`,
    status,
    sent_at: hoursAgo(sentHoursAgo),
    job_done_at: null as string | null,
    updated_at: hoursAgo(sentHoursAgo),
    ...extra,
  });

  it("puts each status in the right group", () => {
    expect(quoteGroup(q("pending", 2), now)).toBe("waiting");
    expect(quoteGroup(q("pending", 30), now)).toBe("action"); // no reply for 24h: chase
    expect(quoteGroup(q("deposit_claimed", 1), now)).toBe("action");
    expect(quoteGroup(q("unpaid_balance", 100), now)).toBe("action");
    expect(quoteGroup(q("slot_locked", 100), now)).toBe("locked");
    expect(quoteGroup(q("completed", 100), now)).toBe("done");
    expect(quoteGroup(q("cancelled", 1), now)).toBe("done");
    expect(quoteGroup(q("pending", 2), now, 30 * 3600_000)).toBe("action"); // demo "simulate older"
  });

  it("orders Needs action: payments to confirm, then balances owed (oldest job first), then ghosted (oldest first)", () => {
    const ghostNew = q("pending", 30);
    const ghostOld = q("pending", 80);
    const owedRecent = q("unpaid_balance", 100, { job_done_at: hoursAgo(5) });
    const owedOld = q("unpaid_balance", 100, { job_done_at: hoursAgo(200) });
    const claim = q("deposit_claimed", 1);
    const g = groupQuotes([ghostNew, owedRecent, claim, ghostOld, owedOld], now);
    expect(g.action.map((x) => x.id)).toEqual([claim.id, owedOld.id, owedRecent.id, ghostOld.id, ghostNew.id]);
    expect(g.waiting).toEqual([]);
  });

  it("maps old email ?tab= links to groups", () => {
    expect(groupFromParam("awaiting")).toBe("action");
    expect(groupFromParam("unpaid")).toBe("action");
    expect(groupFromParam("ghosted")).toBe("action");
    expect(groupFromParam("locked")).toBe("locked");
    expect(groupFromParam("completed")).toBe("done");
    expect(groupFromParam(["done"])).toBe("done");
    expect(groupFromParam("all")).toBeNull();
    expect(groupFromParam(undefined)).toBeNull();
  });
});

describe("money summary", () => {
  // 13 Dec 2026, 12:00 Singapore.
  const now = new Date("2026-12-13T04:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const q = (status: Quote["status"], total: number, deposit: number, extra: Partial<Quote> = {}) => ({
    status,
    total_cents: total,
    deposit_cents: deposit,
    deposit_confirmed_at: null as string | null,
    job_done_at: null as string | null,
    fully_paid_at: null as string | null,
    ...extra,
  });

  it("counts deposits received this Singapore month only, and never cancelled jobs", () => {
    const m = moneySummary(
      [
        q("slot_locked", 18000, 5400, { deposit_confirmed_at: daysAgo(1) }),
        q("completed", 10000, 3000, { deposit_confirmed_at: daysAgo(2), fully_paid_at: daysAgo(1) }),
        q("slot_locked", 9000, 2700, { deposit_confirmed_at: "2026-11-30T15:59:00Z" }), // 30 Nov 23:59 SGT: last month
        q("slot_locked", 9000, 2700, { deposit_confirmed_at: "2026-11-30T16:00:00Z" }), // 1 Dec 00:00 SGT: this month
        q("cancelled", 9000, 2700, { deposit_confirmed_at: daysAgo(1) }),
        q("slot_locked", 9000, 0, { deposit_confirmed_at: daysAgo(1) }), // no deposit taken
      ],
      now,
    );
    expect(m.depositsThisMonthCents).toBe(5400 + 3000 + 2700);
    expect(m.depositsThisMonth).toHaveLength(3);
    expect(m.balancesPaidThisMonthCents).toBe(7000);
  });

  it(`splits balances owed into due and overdue (${OVERDUE_DAYS} days after the job), in cents`, () => {
    const m = moneySummary(
      [
        q("unpaid_balance", 18050, 3000, { job_done_at: daysAgo(2) }),
        q("unpaid_balance", 20000, 5000, { job_done_at: daysAgo(OVERDUE_DAYS) }),
        q("unpaid_balance", 30000, 0, { job_done_at: daysAgo(30) }),
        q("deposit_claimed", 12000, 3600),
      ],
      now,
    );
    expect(m.dueCents).toBe(15050);
    expect(m.overdueCents).toBe(15000 + 30000);
    expect(m.overdue.map((x) => x.total_cents)).toEqual([30000, 20000]); // oldest first
    expect(m.toConfirmCents).toBe(3600);
  });
});

