/** Design Step E: the warranty a quote keeps, price list editing, "Tell … on WhatsApp", repeat business. */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDemoStore, type KeyValueStorage } from "@/lib/demo-storage";
import { groupQuotes } from "@/lib/pipeline";
import { checkPresetList, DEFAULT_PRESETS } from "@/lib/presets";
import { parseDemoParams } from "@/lib/prospects";
import { normalizeQuote } from "@/lib/quote-fields";
import { customerKey, dueForService, isOpenQuote, returningQuoteIds } from "@/lib/repeat";
import { applyQuoteAction } from "@/lib/status";
import { DAY_MS } from "@/lib/time";
import type { Quote, QuoteStatus } from "@/lib/types";
import { balanceChaseMessage, serviceOnly, serviceReminderMessage, tellMovedMessage, tellPaidMessage } from "@/lib/whatsapp";

const ROOT = join(__dirname, "..");
const migration = (f: string) => readFileSync(join(ROOT, "supabase", "migrations", f), "utf8");
// Fri 18 Dec 2026, 10am in Singapore.
const NOW = new Date("2026-12-18T02:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * DAY_MS).toISOString();

let n = 0;
function q(status: QuoteStatus, over: Partial<Quote> = {}): Quote {
  n += 1;
  return normalizeQuote({
    id: `stepEquote${String(n).padStart(6, "0")}`,
    owner_id: "o",
    customer_name: "Mrs Tan",
    customer_phone: "6591234567",
    service_scope: "Chemical wash",
    proposed_slot: "x",
    slot_date: null,
    slot_window: null,
    customer_language: "en",
    total_cents: 8000,
    deposit_cents: 2400,
    status,
    created_at: daysAgo(200),
    updated_at: daysAgo(200),
    sent_at: daysAgo(200),
    deposit_claimed_at: null,
    deposit_confirmed_at: null,
    balance_claimed_at: null,
    job_done_at: status === "completed" ? daysAgo(150) : null,
    fully_paid_at: status === "completed" ? daysAgo(150) : null,
    warranty_expiry: null,
    invoice_number: `INV-${n}`,
    last_chased_at: null,
    chase_count: 0,
    ...over,
  } as Quote);
}

function memoryStorage(): KeyValueStorage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

// ---------------------------------------------------------------------------------------------------
describe("warranty kept per quote", () => {
  it("Off (0 days) completes the job with a receipt only, no warranty date", () => {
    const r = applyQuoteAction(q("unpaid_balance", { job_done_at: daysAgo(1) }), "owner_mark_paid", { actor: "owner", now: NOW, warrantyDays: 0 });
    expect(r.ok && r.patch).toMatchObject({ status: "completed", warranty_expiry: null });
    const r30 = applyQuoteAction(q("slot_locked", { deposit_cents: 8000 }), "owner_mark_done", { actor: "owner", now: NOW, warrantyDays: 30 });
    expect(r30.ok && r30.patch).toMatchObject({ status: "completed", warranty_expiry: "2027-01-17" });
  });

  it("older rows without the column read as the 90-day default; 0 stays 0", () => {
    const raw = { ...q("pending") } as Partial<Quote>;
    delete raw.warranty_days;
    expect(normalizeQuote(raw as Quote).warranty_days).toBe(90);
    expect(normalizeQuote({ ...q("pending"), warranty_days: 0 }).warranty_days).toBe(0);
  });

  it("the balance reminder promises a receipt, not a warranty card, when the quote has none", () => {
    const base = { customerName: "Mrs Tan", companyName: "Apex", totalCents: 10000, depositCents: 3000, link: "L" };
    expect(balanceChaseMessage({ ...base, warrantyDays: 90 })).toContain("your warranty card will appear");
    expect(balanceChaseMessage({ ...base, warrantyDays: 0 })).toContain("your receipt will appear");
    expect(balanceChaseMessage({ ...base, warrantyDays: 0 }, "zh")).toContain("收据");
  });

  it("demo: completing a job uses the quote's own warranty, and the customer page shows it", () => {
    const store = createDemoStore(memoryStorage());
    const s = store.open(parseDemoParams({}), NOW);
    const locked = s.quotes.find((x) => x.status === "slot_locked")!;
    // Pretend the contractor's setting was Off when this quote was sent.
    s.quotes = s.quotes.map((x) => (x.id === locked.id ? { ...x, warranty_days: 0 } : x));
    const storage = memoryStorage();
    storage.setItem("ql:demo:v3", JSON.stringify(s));
    const store2 = createDemoStore(storage);
    expect(store2.view(locked.id, NOW)?.merchant.warranty_days).toBe(0);
    const done = store2.ownerAction(locked.id, "owner_mark_done", NOW);
    expect(done.ok && done.quote.status).toBe("unpaid_balance");
    const paid = store2.ownerAction(locked.id, "owner_mark_paid", NOW);
    expect(paid.ok && paid.quote.warranty_expiry).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------
describe("Tell [business] on WhatsApp", () => {
  it("after I've paid: amount, invoice and slot, in the customer's language", () => {
    const slot = "Fri 18 Dec, 12pm – 3pm";
    expect(tellPaidMessage({ kind: "deposit", amountCents: 3600, invoiceNumber: "INV-00007", slot })).toBe(
      "Hi, I've paid the S$36 deposit for INV-00007 (Fri 18 Dec, 12pm – 3pm)",
    );
    expect(tellPaidMessage({ kind: "balance", amountCents: 8400, invoiceNumber: null, slot })).toBe("Hi, I've paid the S$84 balance for my booking (Fri 18 Dec, 12pm – 3pm)");
    expect(tellPaidMessage({ kind: "deposit", amountCents: 3600, invoiceNumber: "INV-00007", slot: "12月18日（周五）12:00 – 15:00" }, "zh")).toBe(
      "您好，我已付 INV-00007 的订金 S$36（12月18日（周五）12:00 – 15:00）",
    );
    for (const lang of ["ms", "ta"] as const) {
      const m = tellPaidMessage({ kind: "deposit", amountCents: 3600, invoiceNumber: "INV-00007", slot: "S" }, lang);
      expect(m).toContain("S$36");
      expect(m).toContain("INV-00007");
    }
  });

  it("after picking another time: the invoice and the new slot", () => {
    expect(tellMovedMessage({ invoiceNumber: "INV-00007", slot: "Sat 19 Dec, 9am – 12pm" })).toBe("Hi, I've moved my booking INV-00007 to Sat 19 Dec, 9am – 12pm");
    expect(tellMovedMessage({ invoiceNumber: null, slot: "Sat 19 Dec, 9am – 12pm" })).toBe("Hi, I've moved my booking to Sat 19 Dec, 9am – 12pm");
    expect(tellMovedMessage({ invoiceNumber: "INV-00007", slot: "S" }, "ms")).toContain("INV-00007");
  });
});

// ---------------------------------------------------------------------------------------------------
describe("repeat business", () => {
  it("groups customers by phone number, whatever the format", () => {
    expect(customerKey({ customer_phone: "+65 9123 4567", customer_name: "A" })).toBe(customerKey({ customer_phone: "6591234567", customer_name: "B" }));
    expect(customerKey({ customer_phone: "6591234567", customer_name: "A" }, true)).not.toBe(customerKey({ customer_phone: "6591234567", customer_name: "B" }, true));
  });

  it("is due: latest completed job over 90 days ago, nothing open, not reminded in 30 days", () => {
    const due = q("completed", { customer_phone: "6590000001", job_done_at: daysAgo(91), fully_paid_at: daysAgo(91) });
    const recent = q("completed", { customer_phone: "6590000002", job_done_at: daysAgo(89), fully_paid_at: daysAgo(89) });
    const remindedLately = q("completed", { customer_phone: "6590000003", service_reminded_at: daysAgo(10) });
    const remindedLongAgo = q("completed", { customer_phone: "6590000004", service_reminded_at: daysAgo(40) });
    const busyDone = q("completed", { customer_phone: "6590000005" });
    const busyOpen = q("slot_locked", { customer_phone: "6590000005", sent_at: daysAgo(3) });
    const ghostDone = q("completed", { customer_phone: "6590000006", job_done_at: daysAgo(300), fully_paid_at: daysAgo(300) });
    const ghostPending = q("pending", { customer_phone: "6590000006", sent_at: daysAgo(60) });
    const cancelledOnly = q("cancelled", { customer_phone: "6590000007" });
    const list = dueForService([due, recent, remindedLately, remindedLongAgo, busyDone, busyOpen, ghostDone, ghostPending, cancelledOnly], NOW);
    // Longest waiting first. An unanswered quote over 30 days old does not count as open.
    expect(list.map((d) => d.last.id)).toEqual([ghostDone.id, remindedLongAgo.id, due.id]);
  });

  it("uses the customer's latest completed job (its language, and where the reminder is stamped)", () => {
    const older = q("completed", { job_done_at: daysAgo(400), fully_paid_at: daysAgo(400), customer_language: "en" });
    const newer = q("completed", { job_done_at: daysAgo(120), fully_paid_at: daysAgo(120), customer_language: "zh", customer_name: "陈太太" });
    const [d] = dueForService([older, newer], NOW);
    expect(d.last.id).toBe(newer.id);
    // A reminder stamped on an older job does not hide the customer.
    expect(dueForService([{ ...older, service_reminded_at: daysAgo(1) }, newer], NOW)).toHaveLength(1);
    expect(dueForService([older, { ...newer, service_reminded_at: daysAgo(1) }], NOW)).toHaveLength(0);
  });

  it("open quotes: booked or waiting on payment always; unanswered ones for 30 days", () => {
    expect(isOpenQuote(q("deposit_claimed"), NOW)).toBe(true);
    expect(isOpenQuote(q("unpaid_balance"), NOW)).toBe(true);
    expect(isOpenQuote(q("pending", { sent_at: daysAgo(29) }), NOW)).toBe(true);
    expect(isOpenQuote(q("pending", { sent_at: daysAgo(31) }), NOW)).toBe(false);
    expect(isOpenQuote(q("completed"), NOW)).toBe(false);
  });

  it("marks open quotes from customers with an earlier finished job as returning", () => {
    const done = q("completed", { customer_phone: "6598887777" });
    const again = q("pending", { customer_phone: "+65 9888 7777", sent_at: daysAgo(2) });
    const stranger = q("pending", { customer_phone: "6591112222", sent_at: daysAgo(2) });
    const ids = returningQuoteIds([done, again, stranger], NOW);
    expect([...ids]).toEqual([again.id]);
  });

  it("the reminder is in the customer's language, with the service alone and the month", () => {
    expect(serviceOnly("3 × General service")).toBe("General service");
    expect(serviceOnly("化学清洗 × 2")).toBe("化学清洗");
    expect(serviceReminderMessage({ customerName: "Mr Goh", companyName: "Apex Aircon", job: "2 × Chemical wash", month: "August" })).toBe(
      "Hi Mr Goh, it's Apex Aircon. It has been a while since your Chemical wash in August. Would you like to book your next service? Reply here and we will send you a time.",
    );
    const zh = serviceReminderMessage({ customerName: "何女士", companyName: "Apex", job: "化学清洗 × 2", month: "6月" }, "zh");
    expect(zh).toContain("6月");
    expect(zh).toContain("化学清洗");
    expect(zh).not.toContain("× 2");
  });

  it("a reminder does not reorder the Done list (paid jobs sort by when they were paid)", () => {
    const a = q("completed", { fully_paid_at: daysAgo(10), updated_at: daysAgo(10) });
    const b = q("completed", { fully_paid_at: daysAgo(100), updated_at: daysAgo(0) });
    expect(groupQuotes([b, a], NOW).done.map((x) => x.id)).toEqual([a.id, b.id]);
  });

  it("demo: two customers are due, Mrs Tan is returning, and Remind hides a customer", () => {
    const store = createDemoStore(memoryStorage());
    const s = store.open(parseDemoParams({ company: "Apex Aircon", phone: "81234567" }), NOW);
    const due = dueForService(s.quotes, NOW, true);
    expect(due.map((d) => d.last.customer_name)).toEqual(["Mdm Ho", "Mr Goh"]);
    expect(due[0].last.customer_language).toBe("zh");
    const returning = returningQuoteIds(s.quotes, NOW, true);
    expect(s.quotes.filter((x) => returning.has(x.id)).map((x) => `${x.customer_name} ${x.status}`)).toEqual(["Mrs Tan pending"]);

    const goh = due[1].last;
    const r = store.markReminded(goh.id, NOW);
    expect(r.ok && r.quote.service_reminded_at).toBe(NOW.toISOString());
    expect(dueForService(store.read()!.quotes, NOW, true).map((d) => d.last.customer_name)).toEqual(["Mdm Ho"]);
    // Shows again after 30 days (with Mrs Tan, whose unanswered quote is then over 30 days old).
    expect(dueForService(store.read()!.quotes, new Date(NOW.getTime() + 31 * DAY_MS), true).map((d) => d.last.customer_name)).toEqual(["Mdm Ho", "Mrs Tan", "Mr Goh"]);
    // Only finished jobs can be stamped.
    const pending = s.quotes.find((x) => x.status === "pending")!;
    expect(store.markReminded(pending.id, NOW).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------
describe("price list edited from New quote", () => {
  it("accepts a clean list, including a 'your price' service (0)", () => {
    const r = checkPresetList([{ name: "  Chemical   wash ", price_cents: 8000 }, { name: "Installation", price_cents: 0 }]);
    expect(r).toEqual({ ok: true, value: [{ name: "Chemical wash", price_cents: 8000 }, { name: "Installation", price_cents: 0 }] });
  });

  it("refuses duplicates, blanks, bad prices, an empty list and more than 12", () => {
    expect(checkPresetList([{ name: "Wash", price_cents: 1 }, { name: "wash", price_cents: 2 }])).toMatchObject({ ok: false, message: "Each service needs a different name." });
    expect(checkPresetList([{ name: "", price_cents: 100 }])).toMatchObject({ ok: false });
    expect(checkPresetList([{ name: "Wash", price_cents: -1 }])).toMatchObject({ ok: false });
    expect(checkPresetList([{ name: "Wash", price_cents: 1.5 }])).toMatchObject({ ok: false });
    expect(checkPresetList([])).toMatchObject({ ok: false, message: "Add at least one service." });
    expect(checkPresetList(Array.from({ length: 13 }, (_, i) => ({ name: `S${i}`, price_cents: 100 })))).toMatchObject({ ok: false, message: "Up to 12 services." });
    expect(checkPresetList("nope")).toMatchObject({ ok: false });
  });

  it("demo: the edited list is kept with the demo", () => {
    const storage = memoryStorage();
    const store = createDemoStore(storage);
    store.open(parseDemoParams({}), NOW);
    const next = [...DEFAULT_PRESETS.slice(1), { name: "Drain pipe", price_cents: 6000 }];
    expect(store.savePresets(next)).toEqual({ ok: true, presets: next });
    expect(createDemoStore(storage).read()?.presets).toEqual(next);
    expect(store.savePresets([]).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------
describe("migrations 0008 and 0009 (PGlite)", () => {
  const SHIM = `
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `;
  const ME = "88888888-8888-8888-8888-888888888888";
  const OTHER = "99999999-9999-9999-9999-999999999999";
  const BEFORE = [
    "0001_init.sql",
    "0002_stage3.sql",
    "0003_digest_once_per_day.sql",
    "0004_quote_defaults.sql",
    "0005_structured_slot.sql",
    "0006_languages.sql",
    "0007_proof_hold_reslot.sql",
  ];
  let db: PGlite;
  const as = (user: string) => db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  const asServer = () => db.exec("reset role;");
  async function insert(user: string, id: string, extra = "", extraVal = "") {
    await as(user);
    await db.exec(
      `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents${extra})
       values ('${id}', 'Mrs Tan', '6591234567', 'Wash', 'x', 8000, 2400${extraVal})`,
    );
    await asServer();
  }
  const warranty = async (id: string) => (await db.query<{ w: number }>(`select warranty_days as w from public.quotes where id = $1`, [id])).rows[0].w;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of BEFORE) await db.exec(migration(f));
    await db.exec(`insert into auth.users (id, email) values ('${ME}', 'me@example.com'), ('${OTHER}', 'other@example.com');`);
    await db.exec(`update public.profiles set default_warranty_days = 180;`);
    await insert(ME, "E8oldQuoteAAAAAA");
    await db.exec(migration("0008_quote_warranty.sql"));
    await db.exec(migration("0008_quote_warranty.sql")); // safe to re-run
    await db.exec(migration("0009_service_reminders.sql"));
    await db.exec(migration("0009_service_reminders.sql"));
  });
  afterAll(async () => {
    await db.close();
  });

  it("0008: existing quotes get the contractor's current setting; the column is required", async () => {
    expect(await warranty("E8oldQuoteAAAAAA")).toBe(180);
    const col = (await db.query<{ is_nullable: string }>(`select is_nullable from information_schema.columns where table_name = 'quotes' and column_name = 'warranty_days'`)).rows[0];
    expect(col.is_nullable).toBe("NO");
  });

  it("0008: a new quote copies the setting at sending; later changes do not touch it", async () => {
    await db.exec(`update public.profiles set default_warranty_days = 0 where id = '${ME}';`);
    await insert(ME, "E8offQuoteAAAAAA");
    expect(await warranty("E8offQuoteAAAAAA")).toBe(0);
    await db.exec(`update public.profiles set default_warranty_days = 30 where id = '${ME}';`);
    expect(await warranty("E8offQuoteAAAAAA")).toBe(0);
    expect(await warranty("E8oldQuoteAAAAAA")).toBe(180);
  });

  it("0008: the app cannot choose or change a quote's warranty", async () => {
    await expect(insert(ME, "E8forgedAAAAAAAA", ", warranty_days", ", 3650")).rejects.toThrow(/permission denied/);
    await asServer();
    await as(ME);
    await expect(db.exec(`update public.quotes set warranty_days = 3650 where id = 'E8oldQuoteAAAAAA'`)).rejects.toThrow(/permission denied/);
    await asServer();
    await expect(db.exec(`update public.quotes set warranty_days = 4000 where id = 'E8oldQuoteAAAAAA'`)).rejects.toThrow(/quotes_warranty_days_valid/);
  });

  it("0009: the owner can stamp a reminder on their own quote, and only that column", async () => {
    await as(ME);
    const r = await db.query(`update public.quotes set service_reminded_at = now() where id = 'E8oldQuoteAAAAAA' returning id`);
    expect(r.rows).toHaveLength(1);
    await asServer();
    await as(OTHER);
    // RLS: another contractor's update touches no row.
    const other = await db.query(`update public.quotes set service_reminded_at = null where id = 'E8oldQuoteAAAAAA' returning id`);
    expect(other.rows).toHaveLength(0);
    await asServer();
    const stamped = (await db.query<{ set: boolean }>(`select service_reminded_at is not null as set from public.quotes where id = 'E8oldQuoteAAAAAA'`)).rows[0];
    expect(stamped.set).toBe(true);
    await db.exec(`reset role; set role anon;`);
    await expect(db.exec(`update public.quotes set service_reminded_at = now()`)).rejects.toThrow(/permission denied/);
    await asServer();
  });
});
