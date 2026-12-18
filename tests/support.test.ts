/**
 * Rebrand, support and account deletion.
 * - Brand constants and the optional WhatsApp support number.
 * - Every email carries the support address.
 * - No "QuoteLock" left in product code.
 * - Deleting the Auth user (what "Delete my account" does) removes the profile and every quote, and
 *   leaves only anonymous rows behind (PGlite, same shim as rls.test.ts).
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BRAND_DOMAIN, BRAND_NAME, PRIVACY_EMAIL, SUPPORT_EMAIL, supportWhatsAppNumber } from "@/lib/brand";
import { buildDigestEmail, buildPaymentClaimEmail } from "@/lib/email-templates";
import { HOUR_MS } from "@/lib/time";

const ROOT = join(__dirname, "..");

describe("brand", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses the SlotLock SG name, domain and contact emails", () => {
    expect(BRAND_NAME).toBe("SlotLock SG");
    expect(BRAND_DOMAIN).toBe("slotlocksg.com");
    expect(SUPPORT_EMAIL).toBe("support@slotlocksg.com");
    expect(PRIVACY_EMAIL).toBe("privacy@slotlocksg.com");
  });

  it("WhatsApp support number is optional and validated", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_WHATSAPP", "");
    expect(supportWhatsAppNumber()).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_WHATSAPP", "9123 4567");
    expect(supportWhatsAppNumber()).toBe("6591234567");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_WHATSAPP", "12345");
    expect(supportWhatsAppNumber()).toBeNull();
  });
});

describe("emails carry the support address", () => {
  const NOW = new Date("2026-12-15T01:00:00Z");

  it("digest", () => {
    const email = buildDigestEmail({
      companyName: "Apex",
      quotes: [
        {
          id: "a",
          customer_name: "Mrs Tan",
          service_scope: "Wash",
          total_cents: 18000,
          deposit_cents: 3000,
          status: "pending",
          sent_at: new Date(NOW.getTime() - 30 * HOUR_MS).toISOString(),
          chase_count: 0,
        },
      ],
      siteUrl: "https://slotlocksg.com",
      now: NOW,
    })!;
    expect(email.html).toContain(SUPPORT_EMAIL);
    expect(email.html).toContain("SlotLock");
    expect(email.text).toContain(SUPPORT_EMAIL);
  });

  it("payment claim", () => {
    const email = buildPaymentClaimEmail({
      companyName: "Apex",
      customerName: "Mrs Tan",
      amountCents: 3000,
      invoiceNumber: "INV-00001",
      kind: "deposit",
      siteUrl: "https://slotlocksg.com",
    });
    expect(email.html).toContain(SUPPORT_EMAIL);
    expect(email.html).toContain("Sent because a customer of Apex tapped");
    expect(email.html).not.toMatch(/quotelock/i);
  });
});

describe("rename", () => {
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  }

  it("no product code, script or config still says QuoteLock", () => {
    const files = [
      ...["app", "components", "lib", "scripts"].flatMap((d) => walk(join(ROOT, d))),
      join(ROOT, "package.json"),
      join(ROOT, ".env.example"),
    ].filter((f) => /\.(tsx?|mjs|json|example)$/.test(f));
    const offenders = files.filter((f) => /quote\s*lock/i.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("account deletion (database cascade)", () => {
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
  const GONE = "33333333-3333-3333-3333-333333333333";
  const STAYS = "44444444-4444-4444-4444-444444444444";
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql"]) {
      await db.exec(readFileSync(join(ROOT, "supabase", "migrations", f), "utf8"));
    }
    await db.exec(`insert into auth.users (id, email) values ('${GONE}', 'gone@example.com'), ('${STAYS}', 'stays@example.com');`);
    await db.exec(`update public.profiles set referred_by = '${GONE}' where id = '${STAYS}';`);
    for (const [id, owner] of [
      ["gonequote0000001", GONE],
      ["gonequote0000002", GONE],
      ["stayquote0000001", STAYS],
    ]) {
      await db.query(
        `insert into public.quotes (id, owner_id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents)
         values ($1, $2, 'Mrs Tan', '6591234567', 'Aircon Chemical Wash', 'Sat 10am', 18000, 3000)`,
        [id, owner],
      );
    }
    await db.query(`insert into public.events (type, user_id, quote_id) values ('first_quote_sent', $1, 'gonequote0000001')`, [GONE]);
    await db.query(`insert into public.prospects (company, signed_up, signed_up_user_id) values ('Gone Aircon', true, $1)`, [GONE]);

    // What deleteMyAccount() does in the database: delete the Supabase Auth user.
    await db.query(`delete from auth.users where id = $1`, [GONE]);
  });
  afterAll(async () => {
    await db.close();
  });

  it("deletes the profile and every quote of the deleted account only", async () => {
    expect((await db.query(`select 1 from public.profiles where id = $1`, [GONE])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from public.quotes where owner_id = $1`, [GONE])).rows).toHaveLength(0);
    expect((await db.query(`select id from public.quotes`)).rows).toEqual([{ id: "stayquote0000001" }]);
    expect((await db.query(`select 1 from public.profiles where id = $1`, [STAYS])).rows).toHaveLength(1);
  });

  it("keeps only anonymous rows in events, referrals and prospects", async () => {
    const ev = await db.query<{ user_id: string | null; quote_id: string | null }>(`select user_id, quote_id from public.events where type = 'first_quote_sent'`);
    expect(ev.rows).toEqual([{ user_id: null, quote_id: null }]);
    const ref = await db.query<{ referred_by: string | null }>(`select referred_by from public.profiles where id = $1`, [STAYS]);
    expect(ref.rows[0].referred_by).toBeNull();
    const pr = await db.query<{ signed_up_user_id: string | null }>(`select signed_up_user_id from public.prospects where company = 'Gone Aircon'`);
    expect(pr.rows[0].signed_up_user_id).toBeNull();
  });
});
