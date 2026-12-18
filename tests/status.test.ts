import { describe, expect, it } from "vitest";
import {
  ALLOWED_TRANSITIONS,
  amountDueCents,
  applyQuoteAction,
  canTransition,
  CUSTOMER_ACTIONS,
  OWNER_ACTIONS,
  type QuoteAction,
} from "@/lib/status";
import { QUOTE_STATUSES, type QuoteStatus } from "@/lib/types";

const NOW = new Date("2026-12-13T06:00:00Z"); // 2pm Singapore

function quote(status: QuoteStatus, total = 18000, deposit = 3000, job_done_at: string | null = null) {
  return { status, total_cents: total, deposit_cents: deposit, job_done_at };
}

describe("transition table", () => {
  const allowed: [QuoteStatus, QuoteStatus][] = [
    ["pending", "deposit_claimed"],
    ["pending", "slot_locked"],
    ["pending", "cancelled"],
    ["deposit_claimed", "slot_locked"],
    ["deposit_claimed", "pending"],
    ["deposit_claimed", "cancelled"],
    ["slot_locked", "unpaid_balance"],
    ["slot_locked", "completed"],
    ["slot_locked", "cancelled"],
    ["unpaid_balance", "completed"],
  ];

  it("allows exactly the documented transitions", () => {
    for (const from of QUOTE_STATUSES) {
      for (const to of QUOTE_STATUSES) {
        const expected = allowed.some(([f, t]) => f === from && t === to);
        expect(canTransition(from, to), `${from} -> ${to}`).toBe(expected);
      }
    }
  });

  it("has terminal completed and cancelled states", () => {
    expect(ALLOWED_TRANSITIONS.completed).toEqual([]);
    expect(ALLOWED_TRANSITIONS.cancelled).toEqual([]);
  });

  it("blocks skipping ahead", () => {
    expect(canTransition("pending", "completed")).toBe(false);
    expect(canTransition("pending", "unpaid_balance")).toBe(false);
    expect(canTransition("deposit_claimed", "completed")).toBe(false);
    expect(canTransition("unpaid_balance", "pending")).toBe(false);
  });
});

describe("customer actions", () => {
  it("claim deposit: pending -> deposit_claimed", () => {
    const r = applyQuoteAction(quote("pending"), "customer_claim_deposit", { actor: "customer", now: NOW });
    expect(r).toEqual({ ok: true, from: "pending", patch: { status: "deposit_claimed", deposit_claimed_at: NOW.toISOString() } });
  });

  it("claim deposit is blocked when the deposit is 0", () => {
    expect(applyQuoteAction(quote("pending", 18000, 0), "customer_claim_deposit", { actor: "customer" }).ok).toBe(false);
  });

  it("accept: S$0 deposit goes straight to slot_locked", () => {
    const r = applyQuoteAction(quote("pending", 18000, 0), "customer_accept", { actor: "customer", now: NOW });
    expect(r.ok && r.patch.status).toBe("slot_locked");
  });

  it("accept is blocked when a deposit is required", () => {
    expect(applyQuoteAction(quote("pending"), "customer_accept", { actor: "customer" }).ok).toBe(false);
  });

  it("claim balance only records a timestamp, never changes status", () => {
    const r = applyQuoteAction(quote("unpaid_balance"), "customer_claim_balance", { actor: "customer", now: NOW });
    expect(r).toEqual({ ok: true, from: "unpaid_balance", patch: { balance_claimed_at: NOW.toISOString() } });
  });

  it("a customer can never move a quote past deposit_claimed", () => {
    for (const status of QUOTE_STATUSES) {
      for (const action of CUSTOMER_ACTIONS) {
        for (const deposit of [0, 3000]) {
          const r = applyQuoteAction(quote(status, 18000, deposit), action, { actor: "customer" });
          if (!r.ok) continue;
          const to = r.patch.status ?? status;
          // The only customer-driven status changes: claim a deposit, or accept a S$0-deposit quote.
          if (to !== status) {
            expect([`${status}->${to}`]).toContain(
              deposit === 0 ? "pending->slot_locked" : "pending->deposit_claimed",
            );
          }
        }
      }
    }
  });

  it("a customer cannot use owner actions", () => {
    for (const action of OWNER_ACTIONS) {
      for (const status of QUOTE_STATUSES) {
        expect(applyQuoteAction(quote(status), action, { actor: "customer" }).ok).toBe(false);
      }
    }
  });

  it("customer actions are blocked from every other state", () => {
    const cases: [QuoteAction, QuoteStatus[]][] = [
      ["customer_claim_deposit", ["deposit_claimed", "slot_locked", "unpaid_balance", "completed", "cancelled"]],
      ["customer_accept", ["deposit_claimed", "slot_locked", "unpaid_balance", "completed", "cancelled"]],
      ["customer_claim_balance", ["pending", "deposit_claimed", "slot_locked", "completed", "cancelled"]],
    ];
    for (const [action, statuses] of cases) {
      for (const s of statuses) {
        expect(applyQuoteAction(quote(s, 18000, 0), action, { actor: "customer" }).ok, `${action} from ${s}`).toBe(false);
      }
    }
  });
});

describe("owner actions", () => {
  it("confirm deposit from deposit_claimed or pending", () => {
    for (const s of ["pending", "deposit_claimed"] as const) {
      const r = applyQuoteAction(quote(s), "owner_confirm_deposit", { actor: "owner", now: NOW });
      expect(r.ok && r.patch.status).toBe("slot_locked");
    }
  });

  it("not received reverts to pending, clears the claim and restarts the 24-hour hold", () => {
    const now = new Date("2026-12-17T02:00:00Z");
    const r = applyQuoteAction(quote("deposit_claimed"), "owner_reject_deposit", { actor: "owner", now });
    expect(r.ok && r.patch).toEqual({ status: "pending", deposit_claimed_at: null, hold_until: "2026-12-18T02:00:00.000Z" });
  });

  it("mark done with a balance -> unpaid_balance", () => {
    const r = applyQuoteAction(quote("slot_locked", 18000, 3000), "owner_mark_done", { actor: "owner", now: NOW });
    expect(r.ok && r.patch).toEqual({ status: "unpaid_balance", job_done_at: NOW.toISOString() });
  });

  it("mark done with no balance -> completed with a warranty", () => {
    const r = applyQuoteAction(quote("slot_locked", 3000, 3000), "owner_mark_done", { actor: "owner", now: NOW, warrantyDays: 90 });
    expect(r.ok && r.patch.status).toBe("completed");
    expect(r.ok && r.patch.warranty_expiry).toBe("2027-03-13");
  });

  it("mark paid -> completed, warranty counted from the service date (Singapore calendar)", () => {
    // Job done at 11pm SGT on 13 Dec (15:00 UTC); paid two days later.
    const r = applyQuoteAction(quote("unpaid_balance", 18000, 3000, "2026-12-13T15:00:00Z"), "owner_mark_paid", {
      actor: "owner",
      now: new Date("2026-12-15T02:00:00Z"),
      warrantyDays: 90,
    });
    expect(r.ok && r.patch.status).toBe("completed");
    expect(r.ok && r.patch.warranty_expiry).toBe("2027-03-13");
  });

  it("cancel is allowed before the job is done, blocked after", () => {
    for (const s of ["pending", "deposit_claimed", "slot_locked"] as const) {
      expect(applyQuoteAction(quote(s), "owner_cancel", { actor: "owner" }).ok).toBe(true);
    }
    for (const s of ["unpaid_balance", "completed", "cancelled"] as const) {
      expect(applyQuoteAction(quote(s), "owner_cancel", { actor: "owner" }).ok).toBe(false);
    }
  });

  it("blocked owner transitions", () => {
    const blocked: [QuoteAction, QuoteStatus][] = [
      ["owner_reject_deposit", "pending"],
      ["owner_reject_deposit", "slot_locked"],
      ["owner_mark_done", "pending"],
      ["owner_mark_done", "deposit_claimed"],
      ["owner_mark_done", "unpaid_balance"],
      ["owner_mark_paid", "slot_locked"],
      ["owner_mark_paid", "completed"],
      ["owner_confirm_deposit", "slot_locked"],
      ["owner_confirm_deposit", "completed"],
      ["owner_confirm_deposit", "cancelled"],
    ];
    for (const [action, s] of blocked) {
      expect(applyQuoteAction(quote(s), action, { actor: "owner" }).ok, `${action} from ${s}`).toBe(false);
    }
  });

  it("an owner cannot use customer actions", () => {
    for (const action of CUSTOMER_ACTIONS) {
      expect(applyQuoteAction(quote("pending", 18000, 0), action, { actor: "owner" }).ok).toBe(false);
    }
  });

  it("every successful action produces an allowed transition", () => {
    for (const s of QUOTE_STATUSES) {
      for (const action of [...OWNER_ACTIONS, ...CUSTOMER_ACTIONS]) {
        for (const actor of ["owner", "customer"] as const) {
          for (const [total, deposit] of [
            [18000, 3000],
            [3000, 3000],
            [18000, 0],
          ]) {
            const r = applyQuoteAction(quote(s, total, deposit), action, { actor });
            if (r.ok && r.patch.status && r.patch.status !== s) expect(canTransition(s, r.patch.status)).toBe(true);
          }
        }
      }
    }
  });
});

describe("amountDueCents", () => {
  it("is the deposit before confirmation, the balance after, and 0 when closed", () => {
    expect(amountDueCents(quote("pending"))).toBe(3000);
    expect(amountDueCents(quote("deposit_claimed"))).toBe(3000);
    expect(amountDueCents(quote("slot_locked"))).toBe(15000);
    expect(amountDueCents(quote("unpaid_balance"))).toBe(15000);
    expect(amountDueCents(quote("completed"))).toBe(0);
    expect(amountDueCents(quote("cancelled"))).toBe(0);
  });
});
