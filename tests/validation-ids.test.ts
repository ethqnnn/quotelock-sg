import { describe, expect, it } from "vitest";
import { generatePublicId, isValidPublicId } from "@/lib/ids";
import { quoteAge } from "@/lib/pipeline";
import { validateSettingsBusiness } from "@/lib/business";
import { normalizeUen, validateHttpsUrl, validateNewQuote } from "@/lib/validation";
import { chaseMessage, waLink } from "@/lib/whatsapp";

describe("public ids", () => {
  it("are 16 chars, url-safe and unique", () => {
    const ids = new Set(Array.from({ length: 5000 }, () => generatePublicId()));
    expect(ids.size).toBe(5000);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9]{16}$/);
      expect(isValidPublicId(id)).toBe(true);
    }
  });
  it("rejects malformed ids", () => {
    expect(isValidPublicId("short")).toBe(false);
    expect(isValidPublicId("../../etc/passwd")).toBe(false);
    expect(isValidPublicId(123)).toBe(false);
  });
});

describe("validateNewQuote", () => {
  const good = {
    customer_name: "Mrs Tan",
    customer_phone: "9123 4567",
    service_scope: "Aircon Chemical Wash",
    proposed_slot: "Tomorrow, 2:00 PM - 4:00 PM",
    total: "180",
    deposit: "30",
  };
  it("accepts a valid quote and converts to cents", () => {
    const r = validateNewQuote(good);
    expect(r).toEqual({
      ok: true,
      value: {
        customer_name: "Mrs Tan",
        customer_phone: "6591234567",
        service_scope: "Aircon Chemical Wash",
        proposed_slot: "Tomorrow, 2:00 PM - 4:00 PM",
        slot_date: null,
        slot_window: null,
        total_cents: 18000,
        deposit_cents: 3000,
        customer_language: null,
      },
    });
  });
  it("allows a 0 deposit", () => {
    const r = validateNewQuote({ ...good, deposit: "0" });
    expect(r.ok && r.value.deposit_cents).toBe(0);
  });
  it("rejects a deposit above the total, bad phone and missing fields", () => {
    const r = validateNewQuote({ ...good, deposit: "200", customer_phone: "1234", customer_name: " " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["customer_name", "customer_phone", "deposit"]);
  });
});

describe("UEN and onboarding", () => {
  it.each([
    ["53123456a", "53123456A"],
    ["202234567K", "202234567K"],
    ["T08LL1234A", "T08LL1234A"],
    [" 2022 34567k ", "202234567K"],
  ])("normalizes %s", (input, out) => expect(normalizeUen(input)).toBe(out));
  it.each(["", "123", "ABCDEFGHIJ", "2022345678KK"])("rejects %j", (input) => expect(normalizeUen(input)).toBeNull());

  it("Settings: an empty PayNow ID with UEN chosen uses the company UEN", () => {
    const r = validateSettingsBusiness({ company_name: "Apex", uen: "202234567k", paynow_proxy_type: "uen", paynow_proxy_value: "" });
    expect(r.ok && r.value.paynow_proxy_value).toBe("202234567K");
  });
  it("Settings: normalizes a PayNow mobile", () => {
    const r = validateSettingsBusiness({ company_name: "Apex", paynow_proxy_type: "mobile", paynow_proxy_value: "8123 4567" });
    expect(r.ok && r.value.paynow_proxy_value).toBe("6581234567");
  });
  it("only accepts https review links", () => {
    expect(validateHttpsUrl("https://g.page/r/abc/review")).toBe("https://g.page/r/abc/review");
    expect(validateHttpsUrl("http://example.com")).toBeNull();
    expect(validateHttpsUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("whatsapp + ageing", () => {
  it("builds wa.me links with the 65 prefix and encoded text", () => {
    expect(waLink("9123 4567", "Hi & bye")).toBe("https://wa.me/6591234567?text=Hi%20%26%20bye");
  });
  it("varies the chase message by count", () => {
    const q = { customerName: "Mrs Tan", companyName: "Apex", serviceScope: "Wash", proposedSlot: "Sat", link: "https://x/q/1" };
    const msgs = [0, 1, 2, 5].map((n) => chaseMessage(n, q));
    expect(new Set(msgs.slice(0, 3)).size).toBe(3);
    expect(msgs[3]).toBe(msgs[2]);
    expect(msgs.every((m) => m.includes("https://x/q/1"))).toBe(true);
  });
  it("turns amber after 24h and red after 48h", () => {
    const now = new Date("2026-12-13T04:00:00Z");
    const at = (h: number) => ({ status: "pending" as const, sent_at: new Date(now.getTime() - h * 3600_000).toISOString() });
    expect(quoteAge(at(23.9), now)).toBe("fresh");
    expect(quoteAge(at(24), now)).toBe("amber");
    expect(quoteAge(at(47.9), now)).toBe("amber");
    expect(quoteAge(at(48), now)).toBe("red");
    expect(quoteAge({ ...at(100), status: "slot_locked" }, now)).toBe("fresh");
  });
});
