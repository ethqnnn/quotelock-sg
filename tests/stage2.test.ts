import { describe, expect, it } from "vitest";
import { interpretAcraResponse, lookupUen } from "@/lib/acra";
import { graceDaysLeft, mapStripeStatus, pickSubscription } from "@/lib/billing";
import { csvCell, parseCsv, toCsv } from "@/lib/csv";
import { buildDigestEmail, buildPaymentClaimEmail, escapeHtml } from "@/lib/email-templates";
import { hasPaidAccess } from "@/lib/pipeline";

const NOW = new Date("2026-12-13T01:00:00Z"); // 9am Singapore

describe("ACRA UEN lookup", () => {
  const ok = (records: unknown[]) => ({ success: true, result: { records } });

  it("verifies a registered entity", () => {
    const r = interpretAcraResponse(ok([{ uen: "199600940G", entity_name: "DYNASOURCE ENTERPRISE PTE LTD", uen_status_desc: "Registered" }]), "199600940G");
    expect(r).toEqual({ status: "verified", name: "DYNASOURCE ENTERPRISE PTE LTD" });
  });
  it("does not verify a deregistered entity", () => {
    const r = interpretAcraResponse(ok([{ uen: "201201936C", entity_name: "X PTE. LTD.", uen_status_desc: "Deregistered" }]), "201201936C");
    expect(r).toEqual({ status: "inactive", name: "X PTE. LTD.", registryStatus: "Deregistered" });
  });
  it("reports not found and unexpected responses", () => {
    expect(interpretAcraResponse(ok([]), "202234567K")).toEqual({ status: "not_found" });
    expect(interpretAcraResponse({ success: false }, "202234567K").status).toBe("unknown");
    expect(interpretAcraResponse(null, "202234567K").status).toBe("unknown");
  });
  it("never throws on network failure or HTTP errors", async () => {
    const failing = (() => Promise.reject(new Error("offline"))) as unknown as typeof fetch;
    expect(await lookupUen("202234567K", { fetchImpl: failing })).toEqual({ status: "unknown", reason: "offline" });
    const http500 = (() => Promise.resolve(new Response("x", { status: 500 }))) as unknown as typeof fetch;
    expect((await lookupUen("202234567K", { fetchImpl: http500 })).status).toBe("unknown");
  });
  it("sends the UEN as an exact-match filter", async () => {
    let seen = "";
    const spy = ((url: URL) => {
      seen = url.toString();
      return Promise.resolve(Response.json(ok([])));
    }) as unknown as typeof fetch;
    await lookupUen(" 202234567k ", { fetchImpl: spy });
    const u = new URL(seen);
    expect(u.searchParams.get("resource_id")).toBe("d_3f960c10fed6145404ca7b821f263b87");
    expect(JSON.parse(u.searchParams.get("filters")!)).toEqual({ uen: "202234567K" });
  });
});

describe("Stripe status mapping and grace period", () => {
  it("maps Stripe statuses", () => {
    expect(mapStripeStatus("active", "2026-12-01T00:00:00Z", NOW)).toEqual({ subscription_status: "active", past_due_since: null });
    expect(mapStripeStatus("past_due", null, NOW)).toEqual({ subscription_status: "past_due", past_due_since: NOW.toISOString() });
    expect(mapStripeStatus("canceled", null, NOW).subscription_status).toBe("canceled");
    expect(mapStripeStatus("incomplete", null, NOW).subscription_status).toBe("free");
    expect(mapStripeStatus(null, null, NOW).subscription_status).toBe("free");
  });
  it("keeps the original past_due start so retries do not extend the grace period", () => {
    expect(mapStripeStatus("past_due", "2026-12-10T00:00:00Z", NOW).past_due_since).toBe("2026-12-10T00:00:00Z");
  });
  it("gives 7 days of grace, then removes paid access", () => {
    const since = (days: number) => new Date(NOW.getTime() - days * 86400_000).toISOString();
    expect(hasPaidAccess({ subscription_status: "past_due", past_due_since: since(6.9) }, NOW)).toBe(true);
    expect(hasPaidAccess({ subscription_status: "past_due", past_due_since: since(7) }, NOW)).toBe(false);
    expect(graceDaysLeft(since(0), NOW)).toBe(7);
    expect(graceDaysLeft(since(6.5), NOW)).toBe(1);
    expect(graceDaysLeft(since(8), NOW)).toBe(0);
  });
  it("picks the live subscription over newer cancelled ones", () => {
    const picked = pickSubscription([
      { id: "old_active", status: "active", created: 1, priceId: "p" },
      { id: "new_cancelled", status: "canceled", created: 9, priceId: "p" },
    ]);
    expect(picked?.id).toBe("old_active");
    expect(pickSubscription([])).toBeNull();
  });
});

describe("CSV", () => {
  it("escapes quotes, commas and newlines, and neutralises formulas", () => {
    expect(csvCell('Tan "Ah Kow", Blk 1')).toBe('"Tan ""Ah Kow"", Blk 1"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+6591234567")).toBe("'+6591234567");
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
  });
  it("round-trips through the parser", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", ""]]);
    expect(parseCsv(csv)).toEqual([["a", "b"], ["x,y", 'say "hi"'], ["line\nbreak", ""]]);
  });
});

describe("emails", () => {
  const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();
  const q = (id: string, status: "pending" | "unpaid_balance" | "slot_locked", total: number, sentH: number, name = "Mrs Tan") => ({
    id,
    customer_name: name,
    service_scope: "Aircon Chemical Wash",
    total_cents: total,
    deposit_cents: 3000,
    status,
    sent_at: hoursAgo(sentH),
    chase_count: 0,
  });

  it("skips the digest when there is nothing to chase", () => {
    expect(buildDigestEmail({ companyName: "Apex", quotes: [q("a", "pending", 12000, 2), q("b", "slot_locked", 9000, 50)], siteUrl: "https://x", now: NOW })).toBeNull();
  });

  it("summarises quotes to chase, balances owed and money on the table", () => {
    const email = buildDigestEmail({
      companyName: "Apex",
      quotes: [q("a1", "pending", 12000, 30), q("a2", "pending", 8000, 50), q("a3", "pending", 10000, 26), q("b1", "unpaid_balance", 18000, 72), q("c", "pending", 5000, 1)],
      siteUrl: "https://x",
      now: NOW,
    })!;
    // 3 ghosted (120+80+100) + balance (180-30) = 450
    expect(email.subject).toBe("3 quotes with no reply, 1 balance due: S$450 to collect");
    expect(email.text).toContain("https://x/app/chase/a1");
    expect(email.text).toContain("https://x/app/chase/b1?kind=balance");
    expect(email.text).not.toContain("/app/chase/c");
    expect(email.html).toContain("https://x/app/settings");
    expect(email.html).toContain("https://x/app");
  });

  it("uses singular wording", () => {
    const email = buildDigestEmail({ companyName: "Apex", quotes: [q("a1", "pending", 12000, 30)], siteUrl: "https://x", now: NOW })!;
    expect(email.subject).toBe("1 quote with no reply: S$120 to collect");
  });

  it("escapes customer-entered text in HTML", () => {
    const email = buildDigestEmail({ companyName: "<b>Apex</b>", quotes: [q("a1", "pending", 12000, 30, "<script>x</script>")], siteUrl: "https://x", now: NOW })!;
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(escapeHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });

  it("builds the instant payment email with a link to Home", () => {
    const e = buildPaymentClaimEmail({ companyName: "Apex", customerName: "Mrs Tan", amountCents: 3000, invoiceNumber: "INV-00007", kind: "deposit", siteUrl: "https://x" });
    expect(e.subject).toBe("Mrs Tan says they paid the S$30 deposit for INV-00007");
    expect(e.html).toContain("Open SlotLock");
    expect(e.html).toContain('href="https://x/app"');
    expect(e.text).toContain("I got it, lock the slot");
    const b = buildPaymentClaimEmail({ companyName: "Apex", customerName: "Mrs Tan", amountCents: 15000, invoiceNumber: null, kind: "balance", siteUrl: "https://x" });
    expect(b.subject).toBe("Mrs Tan says they paid the S$150 balance");
    expect(b.text).toContain("https://x/app");
    expect(b.text).toContain("Paid in full");
  });
});
