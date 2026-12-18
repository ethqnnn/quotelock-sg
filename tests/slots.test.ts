/** Structured slots (migration 0005): labels, board days and how quotes sit on the board. */
import { describe, expect, it } from "vitest";
import {
  boardBookings,
  boardDays,
  dayLabel,
  isIsoDate,
  parseSlotKey,
  quoteSlotText,
  slotKey,
  slotLabel,
  slotStateForStatus,
} from "@/lib/slots";
import { QUOTE_STATUSES, type QuoteStatus } from "@/lib/types";

describe("slot labels", () => {
  it("builds the display text from date and window", () => {
    expect(slotLabel({ date: "2026-12-17", window: "am" })).toBe("Thu 17 Dec, 9am – 12pm");
    expect(slotLabel({ date: "2026-12-19", window: "pm" })).toBe("Sat 19 Dec, 12pm – 3pm");
    expect(slotLabel({ date: "2027-01-04", window: "eve" })).toBe("Mon 4 Jan, 3pm – 6pm");
    expect(dayLabel("2026-12-21")).toBe("Mon 21 Dec");
  });

  it("falls back to the old free text when a quote has no structured slot", () => {
    expect(quoteSlotText({ slot_date: null, slot_window: null, proposed_slot: "Sat, 10:00 AM - 12:00 PM" })).toBe("Sat, 10:00 AM - 12:00 PM");
    expect(quoteSlotText({ slot_date: "2026-12-17", slot_window: "eve", proposed_slot: "anything" })).toBe("Thu 17 Dec, 3pm – 6pm");
    expect(quoteSlotText({ proposed_slot: "Old demo quote" })).toBe("Old demo quote");
  });

  it("round-trips slot keys and rejects junk", () => {
    expect(parseSlotKey(slotKey({ date: "2026-12-17", window: "pm" }))).toEqual({ date: "2026-12-17", window: "pm" });
    expect(parseSlotKey("2026-02-30.am")).toBeNull();
    expect(parseSlotKey("2026-12-17.night")).toBeNull();
    expect(parseSlotKey(undefined)).toBeNull();
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
  });
});

describe("board days", () => {
  it("starts tomorrow in Singapore time and skips Sundays", () => {
    // Tue 15 Dec 2026, 11pm in Singapore (15:00 UTC).
    expect(boardDays(new Date("2026-12-15T15:00:00Z"))).toEqual(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-21"]);
    // Tue 15 Dec 2026, 4:30pm UTC is already Wed 16 Dec in Singapore.
    expect(boardDays(new Date("2026-12-15T16:30:00Z"))[0]).toBe("2026-12-17");
  });
});

describe("quotes on the board", () => {
  it("held while waiting, locked once the deposit is in, gone when cancelled", () => {
    const expected: Record<QuoteStatus, string | null> = {
      pending: "held",
      deposit_claimed: "held",
      slot_locked: "locked",
      unpaid_balance: "locked",
      completed: "locked",
      cancelled: null,
    };
    for (const s of QUOTE_STATUSES) expect(slotStateForStatus(s)).toBe(expected[s]);
  });

  it("places quotes by slot; a locked quote beats a held one; old quotes stay off", () => {
    const days = ["2026-12-16", "2026-12-17"];
    const q = (id: string, status: QuoteStatus, slot_date: string | null, slot_window: "am" | "pm" | "eve" | null, sent = "2026-12-10T00:00:00Z") => ({
      id,
      status,
      slot_date,
      slot_window,
      sent_at: sent,
    });
    const map = boardBookings(
      [
        q("a", "pending", "2026-12-16", "am"),
        q("b", "slot_locked", "2026-12-16", "am", "2026-12-12T00:00:00Z"),
        q("c", "pending", "2026-12-17", "pm", "2026-12-12T00:00:00Z"),
        q("d", "pending", "2026-12-17", "pm", "2026-12-11T00:00:00Z"),
        q("e", "cancelled", "2026-12-17", "eve"),
        q("f", "pending", null, null),
        q("g", "pending", "2026-12-30", "am"),
      ],
      days,
      new Date("2026-12-15T00:00:00Z"),
    );
    expect(map.get("2026-12-16.am")?.quote.id).toBe("b");
    expect(map.get("2026-12-16.am")?.state).toBe("locked");
    expect(map.get("2026-12-17.pm")?.quote.id).toBe("d");
    expect(map.has("2026-12-17.eve")).toBe(false);
    expect(map.size).toBe(2);
  });
});
