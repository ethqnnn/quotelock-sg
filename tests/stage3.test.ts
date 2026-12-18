/**
 * Stage 3: growth machinery. Database parts run both migrations in PGlite (same shim as rls.test.ts);
 * the demo sandbox, prospect helpers, templates and referral helpers are pure unit tests.
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDemoStore, DEMO_STORAGE_KEY, type KeyValueStorage } from "@/lib/demo-storage";
import { moneySummary, quoteGroup } from "@/lib/pipeline";
import {
  demoLink,
  DEMO_DEFAULTS,
  filterAndSortProspects,
  parseDemoParams,
  parseProspectCsv,
  prospectStatus,
  validateProspect,
  type ProspectWithPlan,
} from "@/lib/prospects";
import { isReferralCode, referralLink, signupHref } from "@/lib/referral";
import { mailtoLink, outreachMessages } from "@/lib/templates";
import { HOUR_MS } from "@/lib/time";

const MIGRATIONS = ["0001_init.sql", "0002_stage3.sql"].map((f) => readFileSync(join(__dirname, "..", "supabase", "migrations", f), "utf8"));

const SUPABASE_SHIM = `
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

const REFERRER = "aaaaaaaa-0000-0000-0000-000000000001";
const REFERRER_CODE = "aaaaaaaa00";
const PROSPECT = "bbbbbbbb-0000-0000-0000-000000000001";

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
describe("database (migration 0002)", () => {
  let db: PGlite;
  let n = 0;
  const newUserId = () => `cccccccc-0000-0000-0000-${String(++n).padStart(12, "0")}`;

  async function signup(meta: unknown): Promise<string> {
    const id = newUserId();
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${id}@example.com`, meta === undefined ? null : JSON.stringify(meta)]);
    return id;
  }
  const profile = async (id: string) =>
    (await db.query<{ referred_by: string | null; referral_code: string }>(`select referred_by, referral_code from public.profiles where id = $1`, [id])).rows[0];
  const prospect = async () =>
    (await db.query<{ signed_up: boolean; signed_up_user_id: string | null; open_count: number; first_opened_at: string | null }>(
      `select signed_up, signed_up_user_id, open_count, first_opened_at from public.prospects where id = $1`,
      [PROSPECT],
    )).rows[0];

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM);
    for (const m of MIGRATIONS) await db.exec(m);
    // Re-running 0002 must be safe.
    await db.exec(MIGRATIONS[1]);
    await db.exec(`grant select, insert, update, delete on all tables in schema public to service_role;`);
    await db.query(`insert into auth.users (id, email) values ($1, 'referrer@example.com')`, [REFERRER]);
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await db.exec(`reset role;`);
    await db.exec(`delete from public.events; delete from public.prospects;`);
    await db.query(`insert into public.prospects (id, company) values ($1, 'Apex Aircon')`, [PROSPECT]);
  });

  it("gives the referrer a predictable referral code", async () => {
    expect((await profile(REFERRER)).referral_code).toBe(REFERRER_CODE);
  });

  it("signup with a referral code and prospect id attributes both and logs one signup event", async () => {
    const id = await signup({ ref: REFERRER_CODE, prospect_id: PROSPECT });
    expect((await profile(id)).referred_by).toBe(REFERRER);
    expect(await prospect()).toMatchObject({ signed_up: true, signed_up_user_id: id });
    const ev = await db.query<{ type: string; prospect_id: string | null }>(`select type, prospect_id from public.events where user_id = $1`, [id]);
    expect(ev.rows).toEqual([{ type: "signup", prospect_id: PROSPECT }]);
  });

  it("a referral code collision never blocks a signup", async () => {
    // Test ids share their first 10 hex digits, which is what the default code is made from.
    const a = await signup(undefined);
    const b = await signup(undefined);
    const [pa, pb] = [await profile(a), await profile(b)];
    expect(pa.referral_code).toMatch(/^[0-9a-f]{10}$/);
    expect(pb.referral_code).toMatch(/^[0-9a-f]{10}$/);
    expect(pa.referral_code).not.toBe(pb.referral_code);
  });

  it("plain signup still works and is logged", async () => {
    const id = await signup(undefined);
    expect(await profile(id)).toBeTruthy();
    expect((await profile(id)).referred_by).toBeNull();
    const ev = await db.query(`select 1 from public.events where user_id = $1 and type = 'signup'`, [id]);
    expect(ev.rows).toHaveLength(1);
  });

  it("bad or hostile metadata never blocks a signup", async () => {
    for (const meta of [
      { ref: "not-a-code", prospect_id: "not-a-uuid" },
      { ref: "ffffffffff", prospect_id: "dddddddd-0000-0000-0000-000000000000" },
      { ref: "x'; drop table public.profiles; --", prospect_id: 42 },
      ["array"],
    ]) {
      const id = await signup(meta);
      expect((await profile(id)).referred_by).toBeNull();
    }
    expect((await prospect()).signed_up).toBe(false);
  });

  it("a prospect is only attributed to the first account that signs up from it", async () => {
    const first = await signup({ prospect_id: PROSPECT });
    await signup({ prospect_id: PROSPECT });
    expect((await prospect()).signed_up_user_id).toBe(first);
  });

  it("first-time events are recorded once per user", async () => {
    const id = await signup(undefined);
    await db.query(`insert into public.events (type, user_id) values ('first_quote_sent', $1)`, [id]);
    await expect(db.query(`insert into public.events (type, user_id) values ('first_quote_sent', $1)`, [id])).rejects.toThrow(/duplicate|unique/i);
    // Non-"first" events are not limited.
    await db.query(`insert into public.events (type, prospect_id) values ('demo_opened', $1), ('demo_opened', $1)`, [PROSPECT]);
  });

  it("record_prospect_open sets first_opened_at once and counts every open", async () => {
    const r1 = await db.query<{ ok: boolean }>(`select public.record_prospect_open($1) as ok`, [PROSPECT]);
    expect(r1.rows[0].ok).toBe(true);
    const firstOpen = (await prospect()).first_opened_at;
    expect(firstOpen).toBeTruthy();
    await db.query(`select public.record_prospect_open($1)`, [PROSPECT]);
    const p = await prospect();
    expect(p.open_count).toBe(2);
    expect(p.first_opened_at).toEqual(firstOpen);
    const ev = await db.query(`select 1 from public.events where type = 'demo_opened' and prospect_id = $1`, [PROSPECT]);
    expect(ev.rows).toHaveLength(2);
    const unknown = await db.query<{ ok: boolean }>(`select public.record_prospect_open('dddddddd-0000-0000-0000-000000000000') as ok`);
    expect(unknown.rows[0].ok).toBe(false);
  });

  it("contractors and anonymous visitors cannot read prospects or events, or call the tracking function", async () => {
    const id = await signup(undefined);
    for (const role of ["authenticated", "anon"]) {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${role === "anon" ? "" : id}', false); set role ${role};`);
      await expect(db.query(`select * from public.prospects`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from public.events`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select public.record_prospect_open($1)`, [PROSPECT])).rejects.toThrow(/permission denied/);
      await expect(db.query(`update public.profiles set referred_by = $1, referral_credited = true where id = $2`, [REFERRER, id])).rejects.toThrow(/permission denied/);
    }
    await db.exec(`reset role;`);
  });
});

// ---------------------------------------------------------------------------
// Demo sandbox
// ---------------------------------------------------------------------------
function memoryStorage(): KeyValueStorage & { writes: number } {
  const m = new Map<string, string>();
  return {
    writes: 0,
    getItem: (k) => m.get(k) ?? null,
    setItem(k, v) {
      this.writes++;
      m.set(k, v);
    },
    removeItem: (k) => void m.delete(k),
  };
}

const NOW = new Date("2026-12-14T02:00:00Z"); // 10am Singapore

describe("demo params", () => {
  it("uses realistic defaults", () => {
    const p = parseDemoParams({});
    expect(p).toEqual({ company: DEMO_DEFAULTS.company, uen: "202234567K", phone: "6591234567", reviewUrl: null, prospectId: null });
  });
  it("reads and cleans prospect values, rejecting anything invalid", () => {
    const p = parseDemoParams({ company: "  Cool   Air Pte Ltd ", uen: "53123456a", phone: "8123 4567", reviewUrl: "https://g.page/r/abc", p: "BBBBBBBB-0000-0000-0000-000000000001" });
    expect(p).toEqual({ company: "Cool Air Pte Ltd", uen: "53123456A", phone: "6581234567", reviewUrl: "https://g.page/r/abc", prospectId: PROSPECT });
    const bad = parseDemoParams({ uen: "nope", phone: "123", reviewUrl: "javascript:alert(1)", p: "x" });
    expect(bad).toMatchObject({ uen: DEMO_DEFAULTS.uen, phone: "6591234567", reviewUrl: null, prospectId: null });
    expect(parseDemoParams({ reviewUrl: "http://insecure.example" }).reviewUrl).toBeNull();
  });
});

describe("demo sandbox store", () => {
  const params = parseDemoParams({ company: "Cool Air Pte Ltd", phone: "81234567", p: PROSPECT });

  it("seeds one job in every pipeline stage, all on the demo company's own number", () => {
    const store = createDemoStore(memoryStorage());
    const s = store.open(params, NOW);
    const statuses = s.quotes.map((q) => q.status);
    for (const st of ["pending", "deposit_claimed", "slot_locked", "unpaid_balance", "completed"]) expect(statuses).toContain(st);
    expect(new Set(s.quotes.map((q) => q.customer_phone))).toEqual(new Set(["6581234567"]));
    expect(new Set(s.quotes.map((q) => q.invoice_number)).size).toBe(s.quotes.length);
    // Amber and red ghosted quotes exist out of the box, plus Ms Wong, who just moved her slot (Step D).
    // "Simulate older than 24h" ghosts her too.
    const needsYou = (offset = 0) => s.quotes.filter((q) => q.status === "pending" && quoteGroup(q, NOW, offset) === "action");
    expect(needsYou().map((q) => q.customer_name).sort()).toEqual(["Mr Lim", "Mrs Tan", "Ms Wong"]);
    expect(needsYou(30 * HOUR_MS)).toHaveLength(3);
    const owed = moneySummary(s.quotes, NOW);
    // Mr Chua's installation: S$1,280 total, S$300 deposit paid.
    expect(owed.dueCents + owed.overdueCents).toBe(98000);
    expect(owed.owedCents).toBe(98000);
  });

  it("keeps state between visits, and starts fresh for a different demo link", () => {
    const storage = memoryStorage();
    const store = createDemoStore(storage);
    const first = store.open(params, NOW);
    expect(store.open(params, NOW).quotes[0].id).toBe(first.quotes[0].id);
    const other = store.open(parseDemoParams({ company: "Other Aircon" }), NOW);
    expect(other.quotes[0].id).not.toBe(first.quotes[0].id);
    expect(other.params.company).toBe("Other Aircon");
  });

  it("recovers from corrupt storage", () => {
    const storage = memoryStorage();
    storage.setItem(DEMO_STORAGE_KEY, "{not json");
    const store = createDemoStore(storage);
    expect(store.read()).toBeNull();
    expect(store.open(params, NOW).quotes.length).toBeGreaterThan(0);
  });

  it("runs the full money loop with the real status machine", () => {
    const store = createDemoStore(memoryStorage());
    store.open(params, NOW);
    const created = store.createQuote({ customer_name: "Mrs Demo", customer_phone: "9123 4567", service_scope: "Aircon Chemical Wash", proposed_slot: "Sat 10am", total: "180", deposit: "30" }, NOW);
    if (!created.ok) throw new Error("create failed");
    const id = created.quote.id;
    expect(created.quote).toMatchObject({ status: "pending", total_cents: 18000, deposit_cents: 3000, invoice_number: "INV-00011", customer_phone: "6591234567" });

    // Customer view shows the demo merchant, never as ACRA-verified.
    const view = store.view(id)!;
    expect(view.merchant).toMatchObject({ company_name: "Cool Air Pte Ltd", uen_verified: false, paynow_proxy_type: "uen" });
    expect(JSON.stringify(view)).not.toContain("owner_id");

    // Customer can claim, but can never confirm their own deposit.
    expect(store.customerAction(id, "customer_claim_deposit", NOW)).toMatchObject({ ok: true, view: { quote: { status: "deposit_claimed" } } });
    expect(store.customerAction(id, "owner_confirm_deposit" as never, NOW).ok).toBe(false);
    expect(store.view(id)!.quote.status).toBe("deposit_claimed");

    expect(store.ownerAction(id, "owner_confirm_deposit", NOW)).toMatchObject({ ok: true, quote: { status: "slot_locked" } });
    expect(store.ownerAction(id, "owner_mark_done", NOW)).toMatchObject({ ok: true, quote: { status: "unpaid_balance" } });
    expect(store.customerAction(id, "customer_claim_balance", NOW)).toMatchObject({ ok: true });
    const paid = store.ownerAction(id, "owner_mark_paid", NOW);
    expect(paid).toMatchObject({ ok: true, quote: { status: "completed", warranty_expiry: "2027-03-14" } });
    expect(store.ownerAction(id, "owner_cancel", NOW).ok).toBe(false);
  });

  it("validates quotes like the real app and records chases", () => {
    const store = createDemoStore(memoryStorage());
    const s = store.open(params, NOW);
    const bad = store.createQuote({ customer_name: "", customer_phone: "123", service_scope: "", proposed_slot: "", total: "x", deposit: "30" }, NOW);
    expect(bad.ok).toBe(false);
    const ghost = s.quotes.find((q) => q.status === "pending")!;
    store.recordChase(ghost.id, NOW);
    store.recordChase(ghost.id, NOW);
    expect(store.read()!.quotes.find((q) => q.id === ghost.id)!.chase_count).toBe(2);
  });

  it("reset gives fresh sample jobs", () => {
    const store = createDemoStore(memoryStorage());
    const before = store.open(params, NOW);
    store.createQuote({ customer_name: "X", customer_phone: "91234567", service_scope: "x", proposed_slot: "x", total: "10", deposit: "0" }, NOW);
    const after = store.reset(params, NOW);
    expect(after.quotes).toHaveLength(before.quotes.length);
    expect(after.nextInvoiceNo).toBe(11);
  });
});

// ---------------------------------------------------------------------------
// Prospects, templates, referrals
// ---------------------------------------------------------------------------
const baseProspect: ProspectWithPlan = {
  id: PROSPECT,
  company: "Apex Aircon",
  uen: "202234567K",
  phone: "6591234567",
  email: "boss@apex.sg",
  review_url: null,
  trade: "aircon",
  contacted_at: null,
  created_at: "2026-12-01T00:00:00Z",
  first_opened_at: null,
  open_count: 0,
  signed_up: false,
  signed_up_user_id: null,
  paying: false,
};

describe("prospects", () => {
  it("derives the furthest status reached", () => {
    expect(prospectStatus(baseProspect)).toBe("not_contacted");
    expect(prospectStatus({ ...baseProspect, contacted_at: "x" })).toBe("contacted");
    expect(prospectStatus({ ...baseProspect, contacted_at: "x", first_opened_at: "y" })).toBe("opened");
    expect(prospectStatus({ ...baseProspect, first_opened_at: "y", signed_up: true })).toBe("signed_up");
    expect(prospectStatus({ ...baseProspect, signed_up: true, paying: true })).toBe("paying");
  });

  it("filters and sorts", () => {
    const list: ProspectWithPlan[] = [
      { ...baseProspect, id: "1", company: "beta", created_at: "2026-12-02T00:00:00Z" },
      { ...baseProspect, id: "2", company: "Alpha", created_at: "2026-12-01T00:00:00Z", first_opened_at: "2026-12-05T00:00:00Z" },
      { ...baseProspect, id: "3", company: "Gamma", created_at: "2026-12-03T00:00:00Z", signed_up: true, paying: true },
    ];
    expect(filterAndSortProspects(list, "all", "newest").map((p) => p.id)).toEqual(["3", "1", "2"]);
    expect(filterAndSortProspects(list, "all", "company").map((p) => p.id)).toEqual(["2", "1", "3"]);
    expect(filterAndSortProspects(list, "all", "status").map((p) => p.id)).toEqual(["3", "2", "1"]);
    expect(filterAndSortProspects(list, "opened", "newest").map((p) => p.id)).toEqual(["2"]);
    expect(filterAndSortProspects(list, "all", "opened")[0].id).toBe("2");
  });

  it("validates a single prospect", () => {
    expect(validateProspect({ company: " Apex ", uen: "202234567k", phone: "9123 4567", email: "Boss@Apex.SG", reviewUrl: "https://g.page/r/x", trade: "aircon" })).toEqual({
      ok: true,
      value: { company: "Apex", uen: "202234567K", phone: "6591234567", email: "boss@apex.sg", review_url: "https://g.page/r/x", trade: "aircon" },
    });
    expect(validateProspect({ company: "Only a name" })).toMatchObject({ ok: true, value: { uen: null, phone: null, email: null, review_url: null, trade: null } });
    const bad = validateProspect({ company: "", uen: "x", phone: "1", email: "nope", reviewUrl: "http://x" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["company", "email", "phone", "reviewUrl", "uen"]);
  });

  it("parses pasted CSV with a header, quotes and bad rows", () => {
    const csv = [
      "company,uen,phone,email,reviewUrl,trade",
      'Apex Aircon Servicing Pte Ltd,202234567K,91234567,boss@apex.sg,https://g.page/r/xyz,aircon',
      '"Cool, Air Pte Ltd",,8123 4567,,,',
      "",
      ",,,,,",
      "No Phone Co,BADUEN,,,,plumbing",
    ].join("\n");
    const r = parseProspectCsv(csv);
    expect(r.rows.map((x) => x.company)).toEqual(["Apex Aircon Servicing Pte Ltd", "Cool, Air Pte Ltd"]);
    expect(r.rows[1].phone).toBe("6581234567");
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].message).toMatch(/UEN/);
  });

  it("caps a bulk paste at 500 rows", () => {
    const csv = Array.from({ length: 502 }, (_, i) => `Co ${i}`).join("\n");
    const r = parseProspectCsv(csv);
    expect(r.rows).toHaveLength(500);
    expect(r.errors).toHaveLength(1);
  });

  it("builds a personalised demo link that round-trips through parseDemoParams", () => {
    const link = demoLink("https://slotlocksg.com", { ...baseProspect, company: "Apex & Sons Aircon", review_url: "https://g.page/r/x" });
    const u = new URL(link);
    expect(u.pathname).toBe("/try");
    const parsed = parseDemoParams(Object.fromEntries(u.searchParams));
    expect(parsed).toEqual({ company: "Apex & Sons Aircon", uen: "202234567K", phone: "6591234567", reviewUrl: "https://g.page/r/x", prospectId: PROSPECT });
  });
});

describe("outreach templates", () => {
  it("fills in company and demo link in all four messages", () => {
    const msgs = outreachMessages({ company: "Apex Aircon", demoLink: "https://slotlocksg.com/try?p=1", trade: null });
    expect(msgs.map((m) => m.id)).toEqual(["day0_whatsapp", "day0_email", "day3_followup", "day7_final"]);
    for (const m of msgs) {
      expect(m.body).toContain("Apex Aircon");
      expect(m.body).toContain("https://slotlocksg.com/try?p=1");
    }
    expect(msgs[1].channel).toBe("email");
    expect(msgs[1].subject).toContain("aircon");
    expect(outreachMessages({ company: "X", demoLink: "L", trade: "Plumbing" })[0].body).toContain("plumbing contractors");
  });
  it("builds mailto links", () => {
    expect(mailtoLink("a@b.sg", "Hi there", "Line 1\nLine 2")).toBe("mailto:a%40b.sg?subject=Hi%20there&body=Line%201%0ALine%202");
  });
});

describe("referrals", () => {
  it("validates codes and builds links", () => {
    expect(isReferralCode("0123456789")).toBe(true);
    expect(isReferralCode("01234567890")).toBe(false);
    expect(isReferralCode("ABCDEF0123")).toBe(false);
    expect(referralLink("https://slotlocksg.com/", "0123456789")).toBe("https://slotlocksg.com/?ref=0123456789");
  });
  it("carries only valid ref and prospect values to the signup page", () => {
    expect(signupHref("")).toBe("/login");
    expect(signupHref("?ref=0123456789&utm_source=x")).toBe("/login?ref=0123456789");
    expect(signupHref(`?ref=evil&p=${PROSPECT}`)).toBe(`/login?p=${PROSPECT}`);
  });
});
