/**
 * Row Level Security tests. Runs every real migration, in order, in an in-process Postgres (PGlite)
 * with a minimal stand-in for Supabase's auth and storage schemas and roles, then acts as
 * different users the way a contractor's own login would against the Supabase API.
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const MIGRATIONS_DIR = join(__dirname, "..", "supabase", "migrations");
const MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => ({ name: f, sql: readFileSync(join(MIGRATIONS_DIR, f), "utf8") }));

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
/** Stand-ins for the email codes the app registers at sign-in (migration 0010). */
const ALICE_EMAIL_HASH = "a".repeat(64);
const BOB_EMAIL_HASH = "b".repeat(64);

// Mirrors what a fresh Supabase project provides before our migration runs.
const SUPABASE_SHIM = `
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

let db: PGlite;

async function asSuper() {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
}
async function asUser(id: string) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated;`);
}
async function asAnon() {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`);
}

async function insertQuote(id: string, owner?: string) {
  return db.query(
    `insert into public.quotes (id, ${owner ? "owner_id," : ""} customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents)
     values ($1, ${owner ? "$2::uuid," : ""} 'Mrs Tan', '6591234567', 'Aircon Chemical Wash', 'Sat 10am', 18000, 3000)
     returning id, invoice_number, status`,
    owner ? [id, owner] : [id],
  );
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  for (const m of MIGRATIONS) await db.exec(m.sql);
  await db.exec(`
    insert into auth.users (id, email) values ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com');
    grant select, insert, update, delete on all tables in schema public to service_role;
  `);
  await registerEmails();
});

afterAll(async () => {
  await db.close();
});

/** What the app does at sign-in (migration 0010): each account's email is in the ledger. */
async function registerEmails() {
  await asSuper();
  await db.exec(`
    delete from public.identity_ledger;
    insert into public.identity_ledger (identity_hash, kind, profile_id) values
      ('${ALICE_EMAIL_HASH}', 'email', '${ALICE}'), ('${BOB_EMAIL_HASH}', 'email', '${BOB}');
  `);
}

beforeEach(async () => {
  await asSuper();
  await db.exec(`
    delete from public.quotes;
    delete from auth.users where id not in ('${ALICE}', '${BOB}');
    update public.profiles set free_jobs_used = 0, next_invoice_no = 1, subscription_status = 'free', past_due_since = null,
      ui_language = 'en', default_warranty_days = 90, identity_exempt = false, uen = null, uen_verified = false,
      uen_verified_name = null, paynow_proxy_type = null, paynow_proxy_value = null, business_whatsapp = null;
  `);
  await registerEmails();
});

describe("profiles", () => {
  it("are created automatically on signup with a referral code", async () => {
    await asSuper();
    const r = await db.query<{ id: string; referral_code: string }>(`select id, referral_code from public.profiles order by id`);
    expect(r.rows.map((x) => x.id)).toEqual([ALICE, BOB]);
    expect(r.rows[0].referral_code).toMatch(/^[0-9a-f]{10}$/);
  });

  it("are only visible to their owner", async () => {
    await asUser(ALICE);
    const r = await db.query<{ id: string }>(`select id from public.profiles`);
    expect(r.rows).toEqual([{ id: ALICE }]);
  });

  it("owner can edit business fields but not billing or verification fields", async () => {
    await asUser(ALICE);
    await db.query(`update public.profiles set company_name = 'Apex' where id = $1`, [ALICE]);
    await expect(db.query(`update public.profiles set subscription_status = 'active' where id = $1`, [ALICE])).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.query(`update public.profiles set uen_verified = true where id = $1`, [ALICE])).rejects.toThrow(/permission denied/);
    await expect(db.query(`update public.profiles set free_jobs_used = 0 where id = $1`, [ALICE])).rejects.toThrow(/permission denied/);
  });

  it("cannot edit another contractor's profile", async () => {
    await asUser(BOB);
    const r = await db.query(`update public.profiles set company_name = 'Hacked' where id = $1`, [ALICE]);
    expect(r.affectedRows).toBe(0);
  });

  it("changing the UEN clears verification", async () => {
    await asSuper();
    await db.query(`update public.profiles set uen = '202234567K', uen_verified = true, uen_verified_name = 'APEX' where id = $1`, [ALICE]);
    // Since 0010 the server saves the UEN (contractors cannot write it); the trigger still clears it.
    await db.exec(`set role service_role`);
    await db.query(`update public.profiles set uen = '53123456A' where id = $1`, [ALICE]);
    await asSuper();
    const r = await db.query<{ uen_verified: boolean; uen_verified_name: string | null }>(
      `select uen_verified, uen_verified_name from public.profiles where id = $1`,
      [ALICE],
    );
    expect(r.rows[0]).toEqual({ uen_verified: false, uen_verified_name: null });
  });
});

describe("quotes RLS", () => {
  it("one contractor cannot read, update or create another's quotes", async () => {
    await asUser(ALICE);
    await insertQuote("aliceQuote000001");

    await asUser(BOB);
    expect((await db.query(`select * from public.quotes`)).rows).toEqual([]);
    expect((await db.query(`select * from public.quotes where id = 'aliceQuote000001'`)).rows).toEqual([]);
    const upd = await db.query(`update public.quotes set status = 'cancelled' where id = 'aliceQuote000001'`);
    expect(upd.affectedRows).toBe(0);
    await expect(insertQuote("bobForgesAlice01", ALICE)).rejects.toThrow(/row-level security/);

    await asUser(ALICE);
    const mine = await db.query<{ id: string; status: string }>(`select id, status from public.quotes`);
    expect(mine.rows).toEqual([{ id: "aliceQuote000001", status: "pending" }]);
  });

  it("anonymous visitors cannot read quotes or profiles directly", async () => {
    await asUser(ALICE);
    await insertQuote("aliceQuote000002");
    await asAnon();
    await expect(db.query(`select * from public.quotes`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select * from public.profiles`)).rejects.toThrow(/permission denied/);
  });

  it("owners cannot change protected quote columns", async () => {
    await asUser(ALICE);
    await insertQuote("aliceQuote000003");
    await expect(db.query(`update public.quotes set total_cents = 1 where id = 'aliceQuote000003'`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update public.quotes set owner_id = '${BOB}' where id = 'aliceQuote000003'`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.query(`update public.quotes set invoice_number = 'X' where id = 'aliceQuote000003'`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it("assigns per-contractor invoice numbers and forces status to pending", async () => {
    await asUser(ALICE);
    const a1 = await insertQuote("aliceQuote000004");
    const a2 = await insertQuote("aliceQuote000005");
    await asUser(BOB);
    const b1 = await insertQuote("bobQuote00000001");
    expect(a1.rows[0]).toMatchObject({ invoice_number: "INV-00001", status: "pending" });
    expect(a2.rows[0]).toMatchObject({ invoice_number: "INV-00002" });
    expect(b1.rows[0]).toMatchObject({ invoice_number: "INV-00001" });
  });

  it("rejects short or sequential-looking ids and invalid phones", async () => {
    await asUser(ALICE);
    await expect(insertQuote("123")).rejects.toThrow();
    await expect(
      db.query(
        `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents)
         values ('aliceQuote000006', 'X', '12345678', 'Wash', 'Sat', 1000, 0)`,
      ),
    ).rejects.toThrow();
  });

  it("enforces the 10 free jobs limit in the database", async () => {
    await asUser(ALICE);
    for (let i = 0; i < 10; i++) await insertQuote(`aliceFreeJob${String(i).padStart(4, "0")}`);
    await expect(insertQuote("aliceFreeJob0010")).rejects.toThrow(/FREE_LIMIT_REACHED/);

    await asSuper();
    await db.query(`update public.profiles set subscription_status = 'active' where id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceFreeJob0011")).resolves.toBeTruthy();

    // Past due inside the 7-day grace period still works; outside it does not.
    await asSuper();
    await db.query(`update public.profiles set subscription_status = 'past_due', past_due_since = now() - interval '3 days' where id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceFreeJob0012")).resolves.toBeTruthy();
    await asSuper();
    await db.query(`update public.profiles set past_due_since = now() - interval '8 days' where id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceFreeJob0013")).rejects.toThrow(/FREE_LIMIT_REACHED/);
  });
});

describe("admin-only tables", () => {
  it("prospects, events and rate_limits are invisible to contractors and anon", async () => {
    for (const as of [() => asUser(ALICE), asAnon]) {
      await as();
      for (const t of ["prospects", "events", "rate_limits"]) {
        await expect(db.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
      }
    }
  });

  it("rate_limit_hit cannot be called by clients and limits per window", async () => {
    await asUser(ALICE);
    await expect(db.query(`select public.rate_limit_hit('x', 1, 60)`)).rejects.toThrow(/permission denied/);
    await asSuper();
    const hit = async () => (await db.query<{ ok: boolean }>(`select public.rate_limit_hit('ip:1', 2, 600) as ok`)).rows[0].ok;
    expect(await hit()).toBe(true);
    expect(await hit()).toBe(true);
    expect(await hit()).toBe(false);
  });
});

describe("migrations", () => {
  it("runs all of them, in order", () => {
    expect(MIGRATIONS.map((m) => m.name.slice(0, 4))).toEqual(["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008", "0009", "0010"]);
  });

  it("the screenshot bucket is private", async () => {
    await asSuper();
    const r = await db.query<{ public: boolean }>(`select public from storage.buckets where id = 'payment-proofs'`);
    expect(r.rows).toEqual([{ public: false }]);
  });
});

describe("free plan and paid plan, enforced by the database (a contractor's own login, direct API)", () => {
  const count = async () => {
    await asSuper();
    return (await db.query<{ n: number }>(`select free_jobs_used as n from public.profiles where id = $1`, [ALICE])).rows[0].n;
  };

  it("cannot create an 11th quote on the free plan, even in one statement", async () => {
    await asUser(ALICE);
    const values = Array.from({ length: 11 }, (_, i) => `('aliceBatchJob${String(i).padStart(3, "0")}', 'Mrs Tan', '6591234567', 'Wash', 'Sat', 1000, 0)`);
    await expect(
      db.query(`insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents) values ${values.join(",")}`),
    ).rejects.toThrow(/FREE_LIMIT_REACHED/);
    // The whole statement is rolled back: nothing saved, nothing counted.
    expect(await count()).toBe(0);
    await asUser(ALICE);
    expect((await db.query(`select id from public.quotes`)).rows).toEqual([]);
  });

  it("cannot reset the free-job count or any billing field", async () => {
    await asUser(ALICE);
    for (let i = 0; i < 10; i++) await insertQuote(`aliceResetJob${String(i).padStart(3, "0")}`);
    const denied = [
      `free_jobs_used = 0`,
      `next_invoice_no = 1`,
      `subscription_status = 'active'`,
      `subscription_status = 'trialing'`,
      `past_due_since = now()`,
      `subscription_plan = 'yearly'`,
      `stripe_customer_id = 'cus_x'`,
      `stripe_subscription_id = 'sub_x'`,
      `referral_credited = true`,
      `referred_by = '${BOB}'`,
      `last_digest_on = '2020-01-01'`,
      `id = '${BOB}'`,
    ];
    for (const set of denied) {
      await expect(db.query(`update public.profiles set ${set} where id = $1`, [ALICE])).rejects.toThrow(/permission denied/);
    }
    // No second profile row, no deleting jobs.
    await expect(db.query(`insert into public.profiles (id) values ('${ALICE}')`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`delete from public.profiles where id = $1`, [ALICE])).rejects.toThrow(/permission denied/);
    await expect(db.query(`delete from public.quotes`)).rejects.toThrow(/permission denied/);
    // The trigger cannot be called by hand.
    await expect(db.query(`select public.quotes_before_insert()`)).rejects.toThrow();
    expect(await count()).toBe(10);
    await asUser(ALICE);
    await expect(insertQuote("aliceResetJob010")).rejects.toThrow(/FREE_LIMIT_REACHED/);
  });

  it("a quote cannot claim a status, date or invoice number that skips the count", async () => {
    await asUser(ALICE);
    for (const col of ["status", "invoice_number", "created_at", "sent_at", "hold_until", "warranty_days", "proof_count"]) {
      await expect(
        db.query(
          `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents, ${col})
           values ('aliceSkipJob0001', 'X', '6591234567', 'Wash', 'Sat', 1000, 0, ${col === "warranty_days" || col === "proof_count" ? "0" : "null"})`,
        ),
      ).rejects.toThrow(/permission denied/);
    }
    expect(await count()).toBe(0);
  });

  it("only an active, trialing or recently past-due subscription lifts the limit", async () => {
    await asUser(ALICE);
    for (let i = 0; i < 10; i++) await insertQuote(`alicePlanJob0${String(i).padStart(3, "0")}`);
    const cases: [string, string | null, boolean][] = [
      ["active", null, true],
      ["trialing", null, true],
      ["past_due", "6 days", true],
      ["past_due", "8 days", false],
      // Fixed in 0010: past_due with no past_due_since date is not paid.
      ["past_due", null, false],
      ["canceled", null, false],
      ["free", null, false],
    ];
    let n = 0;
    for (const [status, ago, allowed] of cases) {
      await asSuper();
      await db.query(
        `update public.profiles set subscription_status = $2, past_due_since = ${ago ? `now() - interval '${ago}'` : "null"} where id = $1`,
        [ALICE, status],
      );
      await asUser(ALICE);
      const attempt = insertQuote(`alicePlanCase${String(n++).padStart(3, "0")}`);
      if (allowed) await expect(attempt).resolves.toBeTruthy();
      else await expect(attempt).rejects.toThrow(/FREE_LIMIT_REACHED/);
    }
  });
});

describe("columns and functions from migrations 0002 to 0009", () => {
  it("a contractor can set only their own new settings columns", async () => {
    await asUser(ALICE);
    await db.query(`update public.profiles set deposit_percent = 30, ui_language = 'ta' where id = $1`, [ALICE]);
    await asUser(BOB);
    const r = await db.query(`update public.profiles set deposit_percent = 0, ui_language = 'zh' where id = $1`, [ALICE]);
    expect(r.affectedRows).toBe(0);
    await asSuper();
    const p = await db.query(`select deposit_percent, ui_language from public.profiles where id = $1`, [ALICE]);
    expect(p.rows[0]).toEqual({ deposit_percent: 30, ui_language: "ta" });
  });

  it("the database sets the hold and the warranty, whatever the app sends", async () => {
    await asSuper();
    await db.query(`update public.profiles set default_warranty_days = 30 where id = $1`, [ALICE]);
    await asUser(ALICE);
    await insertQuote("aliceTriggers001");
    const q = await db.query<{ warranty_days: number; held_hours: number; customer_language: string }>(
      `select warranty_days, round(extract(epoch from hold_until - now()) / 3600)::int as held_hours, customer_language
         from public.quotes where id = 'aliceTriggers001'`,
    );
    expect(q.rows[0]).toEqual({ warranty_days: 30, held_hours: 24, customer_language: "en" });
  });

  it("a contractor cannot write proof, move, warranty or slot history on their own quotes", async () => {
    await asUser(ALICE);
    await insertQuote("aliceProtect0001");
    for (const set of [
      `proof_path = '${ALICE}/x.jpg'`,
      `proof_uploaded_at = now()`,
      `proof_count = 0`,
      `move_count = 0`,
      `moved_at = now()`,
      `prev_slot_date = null`,
      `prev_proposed_slot = 'x'`,
      `warranty_days = 3650`,
      `customer_language = 'zh'`,
      `slot_date = current_date`,
    ]) {
      await expect(db.query(`update public.quotes set ${set} where id = 'aliceProtect0001'`)).rejects.toThrow(/permission denied/);
    }
    // What 0007 and 0009 do grant, on their own rows only.
    await db.query(`update public.quotes set service_reminded_at = now(), hold_until = now() where id = 'aliceProtect0001'`);
    await asUser(BOB);
    const r = await db.query(`update public.quotes set service_reminded_at = now(), hold_until = now() where id = 'aliceProtect0001'`);
    expect(r.affectedRows).toBe(0);
  });

  it("server-only functions cannot be called by a contractor or a visitor", async () => {
    const calls = [
      `select public.reslot_quote('aliceQuote000001', current_date, 'am', 'Sat')`,
      `select public.claim_digest('${ALICE}', current_date)`,
      `select public.release_digest('${ALICE}', current_date, null)`,
      `select public.record_prospect_open('${ALICE}')`,
      `select public.rate_limit_hit('x', 1, 60)`,
    ];
    for (const as of [() => asUser(ALICE), asAnon]) {
      await as();
      for (const c of calls) await expect(db.query(c)).rejects.toThrow(/permission denied/);
    }
  });

  it("visitors cannot write anything", async () => {
    await asAnon();
    await expect(insertQuote("anonQuote0000001", ALICE)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update public.quotes set status = 'completed'`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update public.profiles set company_name = 'x'`)).rejects.toThrow(/permission denied/);
  });
});

describe("Phase 8: two taps on a money button", () => {
  it("of two compare-and-set updates on the same status, exactly one changes the job", async () => {
    await asUser(ALICE);
    await insertQuote("aliceTwoTapJob001");
    await db.query(`update public.quotes set status = 'deposit_claimed', deposit_claimed_at = now() where id = 'aliceTwoTapJob001'`);
    // The update updateMyQuoteStatus sends: only while the job still has the status the card showed.
    const tap = () =>
      db.query(
        `update public.quotes set status = 'slot_locked', deposit_confirmed_at = now()
          where id = 'aliceTwoTapJob001' and owner_id = $1 and status = 'deposit_claimed' returning id`,
        [ALICE],
      );
    const [a, b] = await Promise.all([tap(), tap()]);
    expect(a.rows.length + b.rows.length).toBe(1);
    // "Not received" from a stale card after the lock: nothing changes.
    const reject = await db.query(
      `update public.quotes set status = 'pending', deposit_claimed_at = null where id = 'aliceTwoTapJob001' and status = 'deposit_claimed' returning id`,
    );
    expect(reject.rows).toEqual([]);
    expect((await db.query<{ status: string }>(`select status from public.quotes where id = 'aliceTwoTapJob001'`)).rows[0].status).toBe("slot_locked");
  });
});

describe("Phase 9: the identity ledger (migration 0010)", () => {
  const CAROL = "33333333-3333-3333-3333-333333333333";
  const DAVE = "44444444-4444-4444-4444-444444444444";
  const h = (c: string) => c.repeat(64);

  async function link(profile: string, hash: string, kind: string): Promise<string> {
    await db.exec(`reset role; set role service_role;`);
    const r = await db.query<{ r: string }>(`select public.link_identity($1, $2, $3) as r`, [profile, hash, kind]);
    await asSuper();
    return r.rows[0].r;
  }
  async function used(id: string) {
    await asSuper();
    return (await db.query<{ n: number }>(`select free_jobs_used as n from public.profiles where id = $1`, [id])).rows[0].n;
  }
  async function newAccount(id: string, emailHash: string) {
    await asSuper();
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id.slice(0, 4)}@example.com`]);
    expect(await link(id, emailHash, "email")).toBe("linked");
  }
  async function jobs(owner: string, n: number, tag: string) {
    await asUser(owner);
    for (let i = 0; i < n; i++) await insertQuote(`${tag}Job${String(i).padStart(4, "0")}xx`);
  }

  it("contractors' logins can neither UPDATE nor INSERT the PayNow, UEN, WhatsApp or exempt columns", async () => {
    await asSuper();
    for (const col of ["uen", "paynow_proxy_type", "paynow_proxy_value", "business_whatsapp", "identity_exempt", "free_jobs_used"]) {
      for (const priv of ["UPDATE", "INSERT"]) {
        const r = await db.query<{ ok: boolean }>(`select has_column_privilege('authenticated', 'public.profiles', $1, $2) as ok`, [col, priv]);
        expect(r.rows[0].ok, `${priv} ${col}`).toBe(false);
      }
    }
    await asUser(ALICE);
    for (const sql of [
      `update public.profiles set uen = '202234567K' where id = '${ALICE}'`,
      `update public.profiles set paynow_proxy_type = 'mobile', paynow_proxy_value = '6591234567' where id = '${ALICE}'`,
      `update public.profiles set business_whatsapp = '6591234567' where id = '${ALICE}'`,
      `update public.profiles set identity_exempt = true where id = '${ALICE}'`,
      `insert into public.profiles (id, identity_exempt) values ('${CAROL}', true)`,
    ]) {
      await expect(db.query(sql), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("everything else in Settings and the business sheet is still the contractor's to save", async () => {
    await asSuper();
    for (const col of ["company_name", "google_review_url", "default_warranty_days", "gst_registered", "gst_reg_no", "digest_enabled", "deposit_percent", "service_presets", "ui_language"]) {
      const r = await db.query<{ ok: boolean }>(`select has_column_privilege('authenticated', 'public.profiles', $1, 'UPDATE') as ok`, [col]);
      expect(r.rows[0].ok, col).toBe(true);
    }
    await asUser(ALICE);
    await db.query(`update public.profiles set company_name = 'Apex', gst_registered = false, digest_enabled = true, deposit_percent = 40 where id = $1`, [ALICE]);
  });

  it("the ledger has no grants for visitors or contractors, and only the server can link", async () => {
    await asSuper();
    for (const role of ["anon", "authenticated"]) {
      for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        const r = await db.query<{ ok: boolean }>(`select has_table_privilege($1, 'public.identity_ledger', $2) as ok`, [role, priv]);
        expect(r.rows[0].ok, `${role} ${priv}`).toBe(false);
      }
      const f = await db.query<{ ok: boolean }>(`select has_function_privilege($1, 'public.link_identity(uuid, text, text)', 'execute') as ok`, [role]);
      expect(f.rows[0].ok, role).toBe(false);
    }
    await asUser(ALICE);
    await expect(db.query(`select * from public.identity_ledger`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select public.link_identity($1, $2, 'phone')`, [ALICE, h("c")])).rejects.toThrow(/permission denied/);
    await asAnon();
    await expect(db.query(`select * from public.identity_ledger`)).rejects.toThrow(/permission denied/);
  });

  it("a free account with no registered email cannot create a quote; paid and admin accounts can", async () => {
    await asSuper();
    await db.query(`delete from public.identity_ledger where profile_id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceNoEmailJob01")).rejects.toThrow(/IDENTITY_NOT_READY/);
    await asSuper();
    await db.query(`update public.profiles set subscription_status = 'active' where id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceNoEmailJob02")).resolves.toBeTruthy();
    await asSuper();
    await db.query(`update public.profiles set subscription_status = 'free', identity_exempt = true where id = $1`, [ALICE]);
    await asUser(ALICE);
    await expect(insertQuote("aliceNoEmailJob03")).resolves.toBeTruthy();
  });

  it("each new quote raises the counts of the account's identifiers", async () => {
    expect(await link(ALICE, h("c"), "phone")).toBe("linked");
    await jobs(ALICE, 3, "aliceCount");
    await asSuper();
    const r = await db.query<{ n: number }>(`select free_jobs_used as n from public.identity_ledger where profile_id = $1 order by kind`, [ALICE]);
    expect(r.rows.map((x) => x.n)).toEqual([3, 3]);
  });

  it("account B cannot take a phone number that account A holds", async () => {
    expect(await link(ALICE, h("c"), "phone")).toBe("linked");
    expect(await link(BOB, h("c"), "phone")).toBe("taken");
    await asSuper();
    const r = await db.query(`select profile_id from public.identity_ledger where identity_hash = $1`, [h("c")]);
    expect(r.rows).toEqual([{ profile_id: ALICE }]);
  });

  it("an unverified UEN does not block anyone, and is not in the ledger", async () => {
    await asSuper();
    await db.query(`update public.profiles set uen = '202234567K' where id = $1`, [ALICE]);
    expect(await link(ALICE, h("d"), "uen")).toBe("unverified");
    expect((await db.query(`select 1 from public.identity_ledger where identity_hash = $1`, [h("d")])).rows).toEqual([]);
    // Bob verifies the same UEN: he holds it. Alice, verified later, is then refused.
    // As the app does: save the UEN (which clears verification), then the ACRA lookup marks it verified.
    await db.query(`update public.profiles set uen = '202234567K' where id = $1`, [BOB]);
    await db.query(`update public.profiles set uen_verified = true where id = $1`, [BOB]);
    expect(await link(BOB, h("d"), "uen")).toBe("linked");
    await db.query(`update public.profiles set uen_verified = true where id = $1`, [ALICE]);
    expect(await link(ALICE, h("d"), "uen")).toBe("taken");
  });

  it("deleting and recreating an account keeps the used count", async () => {
    await newAccount(CAROL, h("e"));
    await jobs(CAROL, 7, "carolDel");
    await asSuper();
    await db.query(`delete from auth.users where id = $1`, [CAROL]);
    const row = await db.query(`select profile_id, free_jobs_used from public.identity_ledger where identity_hash = $1`, [h("e")]);
    expect(row.rows).toEqual([{ profile_id: null, free_jobs_used: 7 }]);
    // Same email, new account.
    await newAccount(DAVE, h("e"));
    expect(await used(DAVE)).toBe(7);
    await jobs(DAVE, 3, "daveAfter");
    await asUser(DAVE);
    await expect(insertQuote("daveAfterJob9999xx")).rejects.toThrow(/FREE_LIMIT_REACHED/);
  });

  it("changing PayNow does not reset the count", async () => {
    expect(await link(ALICE, h("f"), "phone")).toBe("linked");
    await jobs(ALICE, 5, "aliceSwap");
    // The server releases the old number and links the new one.
    await asSuper();
    await db.query(`update public.identity_ledger set profile_id = null where identity_hash = $1`, [h("f")]);
    expect(await link(ALICE, h("9"), "phone")).toBe("linked");
    expect(await used(ALICE)).toBe(5);
    const r = await db.query<{ n: number }>(`select free_jobs_used as n from public.identity_ledger where identity_hash = $1`, [h("9")]);
    expect(r.rows[0].n).toBe(5);
  });

  it("a second account sharing only the WhatsApp number inherits the higher count", async () => {
    await newAccount(CAROL, h("e"));
    expect(await link(CAROL, h("7"), "phone")).toBe("linked");
    await jobs(CAROL, 8, "carolWa");
    await asSuper();
    await db.query(`delete from auth.users where id = $1`, [CAROL]);
    await newAccount(DAVE, h("8"));
    expect(await used(DAVE)).toBe(0);
    expect(await link(DAVE, h("7"), "phone")).toBe("linked");
    expect(await used(DAVE)).toBe(8);
  });

  it("two accounts claiming the same number at the same moment: exactly one gets it", async () => {
    await db.exec(`reset role; set role service_role;`);
    const q = (id: string) => db.query<{ r: string }>(`select public.link_identity($1, $2, 'phone') as r`, [id, h("6")]);
    const [a, b] = await Promise.all([q(ALICE), q(BOB)]);
    await asSuper();
    expect([a.rows[0].r, b.rows[0].r].sort()).toEqual(["linked", "taken"]);
  });

  it("the admin account skips the ledger; paid accounts are not limited by it", async () => {
    await asSuper();
    await db.query(`update public.profiles set identity_exempt = true where id = $1`, [ALICE]);
    expect(await link(ALICE, h("5"), "phone")).toBe("exempt");
    await db.query(`update public.profiles set identity_exempt = false, subscription_status = 'active' where id = $1`, [BOB]);
    await db.query(`update public.identity_ledger set free_jobs_used = 10 where profile_id = $1`, [BOB]);
    await jobs(BOB, 2, "bobPaid");
    expect(await used(BOB)).toBe(12);
  });
});
