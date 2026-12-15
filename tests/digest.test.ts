/**
 * Morning digest: at most one per contractor per Singapore day.
 * Database parts run all three migrations in PGlite (same shim as rls.test.ts); the digest loop and
 * the Resend response classifier are pure unit tests.
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DigestRecipient } from "@/lib/db/digest";
import { runDigest, type DigestDeps } from "@/lib/digest-run";
import { classifyResendResponse, type SendResult } from "@/lib/send-result";
import { HOUR_MS } from "@/lib/time";

const MIGRATION_FILES = ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql"];
const MIGRATIONS = MIGRATION_FILES.map((f) => readFileSync(join(__dirname, "..", "supabase", "migrations", f), "utf8"));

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

const ALICE = "11111111-1111-1111-1111-111111111111";

// ---------------------------------------------------------------------------
// Database (migration 0003)
// ---------------------------------------------------------------------------
describe("database (migration 0003)", () => {
  let db: PGlite;

  async function asSuper() {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
  async function asUser(id: string) {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated;`);
  }
  async function claim(day: string) {
    const r = await db.query<{ ok: boolean }>(`select public.claim_digest($1, $2::date) as ok`, [ALICE, day]);
    return r.rows[0].ok;
  }
  async function lastDigestOn() {
    const r = await db.query<{ d: string | null }>(`select last_digest_on::text as d from public.profiles where id = $1`, [ALICE]);
    return r.rows[0].d;
  }

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM);
    for (const m of MIGRATIONS) await db.exec(m);
    // Safe to run twice.
    await db.exec(MIGRATIONS[2]);
    await db.exec(`insert into auth.users (id, email) values ('${ALICE}', 'alice@example.com');`);
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(async () => {
    await asSuper();
    await db.exec(`update public.profiles set last_digest_on = null where id = '${ALICE}';`);
  });

  it("claims a day once only", async () => {
    expect(await claim("2026-12-15")).toBe(true);
    expect(await claim("2026-12-15")).toBe(false);
    expect(await lastDigestOn()).toBe("2026-12-15");
  });

  it("claims the next day, but never an earlier one", async () => {
    expect(await claim("2026-12-15")).toBe(true);
    expect(await claim("2026-12-16")).toBe(true);
    expect(await claim("2026-12-15")).toBe(false);
    expect(await lastDigestOn()).toBe("2026-12-16");
  });

  it("release restores the previous date so a later run can retry", async () => {
    expect(await claim("2026-12-14")).toBe(true);
    expect(await claim("2026-12-15")).toBe(true);
    await db.query(`select public.release_digest($1, '2026-12-15'::date, '2026-12-14'::date)`, [ALICE]);
    expect(await lastDigestOn()).toBe("2026-12-14");
    expect(await claim("2026-12-15")).toBe(true);
  });

  it("release never clears a different day's claim", async () => {
    expect(await claim("2026-12-16")).toBe(true);
    const r = await db.query<{ ok: boolean }>(`select public.release_digest($1, '2026-12-15'::date, null) as ok`, [ALICE]);
    expect(r.rows[0].ok).toBe(false);
    expect(await lastDigestOn()).toBe("2026-12-16");
  });

  it("contractors cannot write last_digest_on or call the functions", async () => {
    await asUser(ALICE);
    await expect(db.exec(`update public.profiles set last_digest_on = '2026-12-15' where id = '${ALICE}'`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select public.claim_digest($1, '2026-12-15'::date)`, [ALICE])).rejects.toThrow(/permission denied/);
    await expect(db.query(`select public.release_digest($1, '2026-12-15'::date, null)`, [ALICE])).rejects.toThrow(/permission denied/);
    // They can still read their own profile, including the new column.
    const r = await db.query<{ d: string | null }>(`select last_digest_on::text as d from public.profiles where id = $1`, [ALICE]);
    expect(r.rows).toHaveLength(1);
    await asSuper();
  });
});

// ---------------------------------------------------------------------------
// Resend response classification
// ---------------------------------------------------------------------------
describe("classifyResendResponse", () => {
  it("2xx is sent", () => {
    expect(classifyResendResponse(200, `{"id":"abc"}`)).toBe("sent");
  });
  it("409 idempotency conflicts are duplicates, not failures", () => {
    expect(classifyResendResponse(409, `{"statusCode":409,"name":"invalid_idempotent_request","message":"x"}`)).toBe("duplicate");
    expect(classifyResendResponse(409, `{"statusCode":409,"name":"concurrent_idempotent_requests","message":"x"}`)).toBe("duplicate");
  });
  it("anything else is failed", () => {
    expect(classifyResendResponse(409, `{"name":"something_else"}`)).toBe("failed");
    expect(classifyResendResponse(409, "not json")).toBe("failed");
    expect(classifyResendResponse(422, `{"name":"validation_error"}`)).toBe("failed");
    expect(classifyResendResponse(500, "")).toBe("failed");
    expect(classifyResendResponse(400, `{"name":"invalid_idempotency_key"}`)).toBe("failed");
  });
});

// ---------------------------------------------------------------------------
// Digest loop
// ---------------------------------------------------------------------------
describe("runDigest", () => {
  const NOW = new Date("2026-12-15T01:00:00Z"); // 09:00 Singapore
  const DAY = "2026-12-15";
  const SITE = "https://example.sg";

  function recipient(id: string, opts: { last?: string | null; ghosted?: boolean } = {}): DigestRecipient {
    const sentAt = new Date(NOW.getTime() - (opts.ghosted === false ? 1 : 30) * HOUR_MS).toISOString();
    return {
      id,
      email: `${id}@example.sg`,
      company_name: `Co ${id}`,
      last_digest_on: opts.last ?? null,
      quotes: [
        { id: `q-${id}`, customer_name: "Mrs Tan", service_scope: "Wash", total_cents: 18000, deposit_cents: 3000, status: "pending", sent_at: sentAt, chase_count: 0 },
      ],
    };
  }

  /** In-memory stand-in for the database claim, with the same compare-and-set rules. */
  function fakeDeps(sendResults: Record<string, SendResult> = {}, initial: Record<string, string | null> = {}) {
    const last = new Map<string, string | null>(Object.entries(initial));
    const sends: string[] = [];
    const releases: string[] = [];
    const deps: DigestDeps = {
      claim: async (id, day) => {
        const cur = last.get(id) ?? null;
        if (cur !== null && cur >= day) return false;
        last.set(id, day);
        return true;
      },
      release: async (id, day, previous) => {
        releases.push(id);
        if (last.get(id) === day) last.set(id, previous);
      },
      send: async (msg) => {
        sends.push(msg.idempotencyKey);
        return sendResults[msg.to.split("@")[0]] ?? "sent";
      },
      log: () => {},
    };
    return { deps, last, sends, releases };
  }

  it("sends once, then a second run the same day sends nothing and counts no failures", async () => {
    const f = fakeDeps();
    const recipients = [recipient("a"), recipient("b")];
    const first = await runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(first).toMatchObject({ sent: 2, alreadySent: 0, failed: 0, skipped: 0 });
    expect(f.sends).toEqual([`digest-a-${DAY}`, `digest-b-${DAY}`]);

    // Second run with stale recipient data (last_digest_on read before the first run finished).
    const second = await runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(second).toMatchObject({ sent: 0, alreadySent: 2, failed: 0 });
    expect(f.sends).toHaveLength(2);
  });

  it("skips contractors already sent today without claiming or sending", async () => {
    const f = fakeDeps({}, { a: DAY });
    const s = await runDigest({ recipients: [recipient("a", { last: DAY })], day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 0, alreadySent: 1, failed: 0 });
    expect(f.sends).toHaveLength(0);
  });

  it("sends again on the next Singapore day", async () => {
    const f = fakeDeps({}, { a: "2026-12-14" });
    const s = await runDigest({ recipients: [recipient("a", { last: "2026-12-14" })], day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 1, alreadySent: 0, failed: 0 });
    expect(f.last.get("a")).toBe(DAY);
  });

  it("nothing to chase is skipped and not claimed", async () => {
    const f = fakeDeps();
    const s = await runDigest({ recipients: [recipient("a", { ghosted: false })], day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 0, skipped: 1, alreadySent: 0, failed: 0 });
    expect(f.last.has("a")).toBe(false);
  });

  it("a Resend duplicate counts as already sent, not failed, and keeps the claim", async () => {
    const f = fakeDeps({ a: "duplicate" });
    const s = await runDigest({ recipients: [recipient("a")], day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 0, alreadySent: 1, failed: 0 });
    expect(f.releases).toHaveLength(0);
    expect(f.last.get("a")).toBe(DAY);
  });

  it("a genuine failure counts as failed and releases the claim so a retry can send", async () => {
    const f = fakeDeps({ a: "failed" }, { a: "2026-12-14" });
    const recipients = [recipient("a", { last: "2026-12-14" })];
    const s = await runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 0, alreadySent: 0, failed: 1 });
    expect(f.last.get("a")).toBe("2026-12-14");

    f.deps.send = async () => "sent";
    const retry = await runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(retry).toMatchObject({ sent: 1, failed: 0 });
  });

  it("a database error while claiming sends nothing and counts as failed; others still go out", async () => {
    const f = fakeDeps();
    const realClaim = f.deps.claim;
    f.deps.claim = async (id, day) => {
      if (id === "a") throw new Error("db down");
      return realClaim(id, day);
    };
    const s = await runDigest({ recipients: [recipient("a"), recipient("b")], day: DAY, now: NOW, siteUrl: SITE }, f.deps);
    expect(s).toMatchObject({ sent: 1, failed: 1 });
    expect(f.sends).toEqual([`digest-b-${DAY}`]);
  });

  it("two runs at the same moment send each digest once", async () => {
    const f = fakeDeps();
    const recipients = [recipient("a"), recipient("b"), recipient("c")];
    const [x, y] = await Promise.all([
      runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps),
      runDigest({ recipients, day: DAY, now: NOW, siteUrl: SITE }, f.deps),
    ]);
    expect(x.sent + y.sent).toBe(3);
    expect(x.alreadySent + y.alreadySent).toBe(3);
    expect(x.failed + y.failed).toBe(0);
    expect(new Set(f.sends).size).toBe(f.sends.length);
  });
});
