/**
 * Row Level Security tests. Runs the real migration in an in-process Postgres (PGlite) with a
 * minimal stand-in for Supabase's auth schema and roles, then acts as different users.
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const MIGRATION = readFileSync(join(__dirname, "..", "supabase", "migrations", "0001_init.sql"), "utf8");

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";

// Mirrors what a fresh Supabase project provides before our migration runs.
const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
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
  await db.exec(MIGRATION);
  await db.exec(`
    insert into auth.users (id, email) values ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com');
    grant select, insert, update, delete on all tables in schema public to service_role;
  `);
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await asSuper();
  await db.exec(`
    delete from public.quotes;
    update public.profiles set free_jobs_used = 0, next_invoice_no = 1, subscription_status = 'free', past_due_since = null;
  `);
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
    await asUser(ALICE);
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
