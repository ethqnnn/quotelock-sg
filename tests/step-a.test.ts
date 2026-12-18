/** Design Step A: navigation, quote wording, status sentences, Home and Money figures, migration 0005. */
import { PGlite } from "@electric-sql/pglite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { navForPath } from "@/components/app/app-shell";
import { pastCustomers, phoneFromText } from "@/components/app/new-quote-flow";
import { formatMoney } from "@/lib/money";
import { bookedThisWeek, moneySummary, needsYou } from "@/lib/pipeline";
import { clampUnits, jobText, MAX_UNITS, totalForUnits } from "@/lib/presets";
import { statusLine } from "@/lib/status-line";
import { HOUR_MS } from "@/lib/time";
import type { Quote, QuoteStatus } from "@/lib/types";
import { validateNewQuote } from "@/lib/validation";
import { greetingName, quoteMessage, slotLockedMessage } from "@/lib/whatsapp";

const ROOT = join(__dirname, "..");
// Thu 17 Dec 2026, 10am in Singapore.
const NOW = new Date("2026-12-17T02:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * HOUR_MS).toISOString();

let n = 0;
function q(status: QuoteStatus, over: Partial<Quote> = {}): Quote {
  n += 1;
  return {
    id: `q${n}`,
    owner_id: "o",
    customer_name: `Customer ${n}`,
    customer_phone: "6591234567",
    service_scope: "Chemical wash",
    proposed_slot: "Fri 18 Dec, 9am – 12pm",
    slot_date: "2026-12-18",
    slot_window: "am",
    customer_language: "en",
    total_cents: 24000,
    deposit_cents: 7200,
    status,
    created_at: ago(2),
    updated_at: ago(1),
    sent_at: ago(2),
    deposit_claimed_at: null,
    deposit_confirmed_at: null,
    balance_claimed_at: null,
    job_done_at: null,
    fully_paid_at: null,
    warranty_expiry: null,
    invoice_number: `INV-000${n}`,
    last_chased_at: null,
    chase_count: 0,
    hold_until: null,
    proof_path: null,
    proof_uploaded_at: null,
    proof_count: 0,
    prev_slot_date: null,
    prev_slot_window: null,
    prev_proposed_slot: null,
    moved_at: null,
    move_count: 0,
    ...over,
  } as Quote;
}

describe("app navigation", () => {
  it("maps every app route to its screen", () => {
    expect(navForPath("/app")).toBe("home");
    expect(navForPath("/app/quotes")).toBe("quotes");
    expect(navForPath("/app/new")).toBe("new");
    expect(navForPath("/app/money")).toBe("money");
    expect(navForPath("/app/settings")).toBe("settings");
    expect(navForPath("/app/upgrade")).toBe("settings");
  });

  it("every screen has a page and a loading state, and the app has an error state", () => {
    for (const dir of ["", "quotes", "new", "money", "settings", "upgrade"]) {
      expect(existsSync(join(ROOT, "app", "app", dir, "page.tsx")), `${dir} page`).toBe(true);
      expect(existsSync(join(ROOT, "app", "app", dir, "loading.tsx")), `${dir} loading`).toBe(true);
    }
    expect(existsSync(join(ROOT, "app", "app", "error.tsx"))).toBe(true);
  });
});

describe("units and money", () => {
  it("writes the job as '3 × Chemical wash', and just the name for one unit", () => {
    expect(jobText("Chemical wash", 1)).toBe("Chemical wash");
    expect(jobText("  Chemical   wash ", 3)).toBe("3 × Chemical wash");
    expect(jobText("", 3)).toBe("");
  });

  it("multiplies the unit price in integer cents and rejects bad input", () => {
    expect(totalForUnits(8000, 3)).toBe(24000);
    expect(totalForUnits(8050, 3)).toBe(24150);
    expect(totalForUnits(null, 3)).toBeNull();
    expect(totalForUnits(-100, 2)).toBeNull();
    expect(totalForUnits(9_000_000, 2)).toBeNull();
    expect(clampUnits(0)).toBe(1);
    expect(clampUnits(999)).toBe(MAX_UNITS);
  });

  it("drops .00 from whole dollars only", () => {
    expect(formatMoney(24000)).toBe("S$240");
    expect(formatMoney(24050)).toBe("S$240.50");
    expect(formatMoney(128000)).toBe("S$1,280");
  });
});

describe("WhatsApp wording", () => {
  const base = { customerName: "Mrs Tan", companyName: "Apex Aircon", job: "3 × Chemical wash", slot: "Fri 18 Dec, 9am – 12pm", totalCents: 24000, link: "https://x/q/abc" };

  it("quote message: deposit line, or a confirm line when there is no deposit", () => {
    expect(quoteMessage({ ...base, depositCents: 7200 })).toBe(
      "Hi Mrs Tan, here is your quote from Apex Aircon.\n3 × Chemical wash: S$240\nSlot: Fri 18 Dec, 9am – 12pm\nPay the S$72 deposit to lock your slot:\nhttps://x/q/abc",
    );
    expect(quoteMessage({ ...base, depositCents: 0 })).toContain("\nConfirm your slot here:\n");
  });

  it("slot locked message confirms the deposit and the slot", () => {
    const msg = slotLockedMessage({ customerName: "Mrs Tan", companyName: "Apex Aircon", slot: base.slot, depositCents: 7200, link: base.link });
    expect(msg).toContain("received your S$72 deposit");
    expect(msg).toContain("Your slot is confirmed: Fri 18 Dec, 9am – 12pm.");
    expect(slotLockedMessage({ customerName: "Mrs Tan", companyName: "A", slot: "x", depositCents: 0, link: "l" })).not.toContain("deposit");
  });

  it("never greets a customer by their title alone, and uses no middle dots", () => {
    expect(greetingName("mdm  Siti Aminah")).toBe("mdm Siti");
    expect(greetingName("Dr. Lim Wei")).toBe("Dr. Lim");
    expect(quoteMessage({ ...base, depositCents: 7200 })).not.toContain("·");
  });
});

describe("structured slot in validation", () => {
  const input = { customer_name: "Mrs Tan", customer_phone: "91234567", service_scope: "Wash", total: "240", deposit: "72" };

  it("builds the slot text on the server from date and window", () => {
    const v = validateNewQuote({ ...input, slot_date: "2026-12-18", slot_window: "am", proposed_slot: "ignored" });
    expect(v.ok && v.value).toMatchObject({ slot_date: "2026-12-18", slot_window: "am", proposed_slot: "Fri 18 Dec, 9am – 12pm" });
  });

  it("rejects half a slot, a bad window, or no slot", () => {
    for (const extra of [{ slot_date: "2026-12-18" }, { slot_window: "am" }, { slot_date: "2026-12-18", slot_window: "night" }, {}]) {
      const v = validateNewQuote({ ...input, ...extra });
      expect(v.ok, JSON.stringify(extra)).toBe(false);
      if (!v.ok) expect(v.errors.proposed_slot).toBe("Pick a day and a time.");
    }
  });
});

describe("status sentences", () => {
  it("say what is happening in plain words", () => {
    expect(statusLine(q("pending", { sent_at: ago(0.2) }), NOW)).toEqual({ text: "Sent just now, waiting for a reply", tone: "amber" });
    expect(statusLine(q("pending", { sent_at: ago(3) }), NOW).text).toMatch(/^Sent .+ ago, waiting for a reply$/);
    expect(statusLine(q("pending", { sent_at: ago(50) }), NOW).text).toMatch(/^No reply for /);
    expect(statusLine(q("deposit_claimed"), NOW)).toEqual({ text: "Says they paid the S$72 deposit", tone: "pine" });
    expect(statusLine(q("slot_locked"), NOW)).toEqual({ text: "Deposit paid, slot locked", tone: "pine" });
    expect(statusLine(q("slot_locked", { slot_date: "2026-12-15" }), NOW)).toEqual({ text: "Job day was Tue 15 Dec. Done?", tone: "amber" });
    expect(statusLine(q("unpaid_balance", { job_done_at: ago(24 * 10) }), NOW)).toMatchObject({ tone: "red" });
    expect(statusLine(q("unpaid_balance", { job_done_at: ago(24), balance_claimed_at: ago(1) }), NOW).text).toBe("Says they paid the S$168 balance");
    expect(statusLine(q("cancelled"), NOW)).toEqual({ text: "Cancelled", tone: "sub" });
  });
});

describe("Home and Money figures", () => {
  it("Needs you: claimed payments first, then booked jobs whose day has passed", () => {
    const claimed = q("deposit_claimed");
    const past = q("slot_locked", { slot_date: "2026-12-15" });
    const future = q("slot_locked", { slot_date: "2026-12-19" });
    const list = needsYou([future, past, claimed], NOW);
    expect(list.map((x) => x.id)).toContain(claimed.id);
    expect(list.map((x) => x.id)).toContain(past.id);
    expect(list.map((x) => x.id)).not.toContain(future.id);
    expect(list.indexOf(claimed)).toBeLessThan(list.indexOf(past));
  });

  it("Booked this week: locked jobs in the next 7 days, soonest first; free-text slots are left out", () => {
    const later = q("slot_locked", { slot_date: "2026-12-21", slot_window: "am" });
    const sooner = q("slot_locked", { slot_date: "2026-12-18", slot_window: "pm" });
    const soonest = q("slot_locked", { slot_date: "2026-12-18", slot_window: "am" });
    const free = q("slot_locked", { slot_date: null, slot_window: null });
    const far = q("slot_locked", { slot_date: "2027-01-10" });
    expect(bookedThisWeek([later, far, free, sooner, soonest], NOW).map((x) => x.id)).toEqual([soonest.id, sooner.id, later.id]);
  });

  it("Came in this month: deposits and balances, newest first; owed adds up balances", () => {
    const dep = q("slot_locked", { deposit_confirmed_at: ago(48) });
    const full = q("completed", { deposit_cents: 0, fully_paid_at: ago(5) });
    const owing = q("unpaid_balance", { job_done_at: ago(24) });
    const m = moneySummary([dep, full, owing], NOW);
    expect(m.cameIn.map((c) => [c.quote.id, c.kind, c.cents])).toEqual([
      [full.id, "full", 24000],
      [dep.id, "deposit", 7200],
    ]);
    expect(m.cameInCents).toBe(31200);
    expect(m.owedCents).toBe(16800);
  });
});

describe("new quote helpers", () => {
  it("finds a Singapore number in pasted WhatsApp text", () => {
    expect(phoneFromText("Mrs Tan +65 9123 4567")).toBe("91234567");
    expect(phoneFromText("call 8123-4567 pls")).toBe("81234567");
    expect(phoneFromText("my unit is #12-345")).toBeNull();
    expect(phoneFromText("+60 12 345 6789")).toBeNull();
  });

  it("past customers: newest first, one per person, no cancelled quotes", () => {
    const a1 = q("completed", { customer_name: "Mrs Tan", sent_at: ago(500) });
    const a2 = q("completed", { customer_name: "mrs tan", sent_at: ago(100) });
    const b = q("cancelled", { customer_name: "Mr Lim", customer_phone: "6581234567" });
    expect(pastCustomers([a1, a2, b]).map((c) => c.name)).toEqual(["mrs tan"]);
  });
});

describe("migration 0005 (PGlite)", () => {
  const SHIM = `
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `;
  const ME = "66666666-6666-6666-6666-666666666666";
  const MIGRATIONS = ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql", "0004_quote_defaults.sql", "0005_structured_slot.sql"];
  let db: PGlite;

  const insert = (id: string, date: string | null, window: string | null) =>
    db.query(
      `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, slot_date, slot_window, total_cents, deposit_cents)
       values ($1, 'Mrs Tan', '6591234567', 'Wash', 'Fri 18 Dec, 9am – 12pm', $2, $3, 24000, 7200) returning slot_date::text, slot_window`,
      [id, date, window],
    );

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of MIGRATIONS) await db.exec(readFileSync(join(ROOT, "supabase", "migrations", f), "utf8"));
    await db.exec(readFileSync(join(ROOT, "supabase", "migrations", "0005_structured_slot.sql"), "utf8")); // safe to re-run
    await db.exec(`insert into auth.users (id, email) values ('${ME}', 'me@example.com');`);
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ME}', false); set role authenticated;`);
  });
  afterAll(async () => {
    await db.close();
  });

  it("a contractor can create a quote with a slot, or without one", async () => {
    expect((await insert("SlotQuoteAAAAAAAAAAAA1", "2026-12-18", "am")).rows[0]).toEqual({ slot_date: "2026-12-18", slot_window: "am" });
    expect((await insert("SlotQuoteAAAAAAAAAAAA2", null, null)).rows[0]).toEqual({ slot_date: null, slot_window: null });
  });

  it("rejects an unknown window and half a slot", async () => {
    await expect(insert("SlotQuoteAAAAAAAAAAAA3", "2026-12-18", "night")).rejects.toThrow(/quotes_slot_window_valid/);
    await expect(insert("SlotQuoteAAAAAAAAAAAA4", "2026-12-18", null)).rejects.toThrow(/quotes_slot_pair/);
    await expect(insert("SlotQuoteAAAAAAAAAAAA5", null, "pm")).rejects.toThrow(/quotes_slot_pair/);
  });

  it("the slot cannot be changed after sending (no update grant; Step D will add a safe path)", async () => {
    await expect(db.exec(`update public.quotes set slot_date = '2026-12-19' where id = 'SlotQuoteAAAAAAAAAAAA1'`)).rejects.toThrow(/permission denied/);
  });
});
