/**
 * Redesign Phase 2: no setup wall, business details at first send, presets and deposit defaults.
 * Pure rules plus migration 0004 in PGlite (same shim as rls.test.ts).
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasBusinessBasics, impliedFromBasics, validateBusinessBasics, validateSettingsBusiness } from "@/lib/business";
import { clampPercent, DEFAULT_DEPOSIT_PERCENT, DEFAULT_PRESETS, depositForPercent, parsePresets, validatePresets } from "@/lib/presets";

const ROOT = join(__dirname, "..");
const MIGRATION_0004 = readFileSync(join(ROOT, "supabase", "migrations", "0004_quote_defaults.sql"), "utf8");

describe("onboarding gate: business basics", () => {
  it("needs a name and a PayNow ID, nothing else", () => {
    expect(hasBusinessBasics(null)).toBe(false);
    expect(hasBusinessBasics({ company_name: "Apex", paynow_proxy_type: null, paynow_proxy_value: null })).toBe(false);
    expect(hasBusinessBasics({ company_name: "  ", paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567" })).toBe(false);
    expect(hasBusinessBasics({ company_name: "Apex", paynow_proxy_type: "mobile", paynow_proxy_value: "" })).toBe(false);
    expect(hasBusinessBasics({ company_name: "Apex", paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567" })).toBe(true);
    expect(hasBusinessBasics({ company_name: "Apex", paynow_proxy_type: "uen", paynow_proxy_value: "202234567K" })).toBe(true);
  });

  it("the first-send sheet validates and normalizes", () => {
    const ok = validateBusinessBasics({ company_name: "  Apex   Aircon ", paynow_proxy_type: "mobile", paynow_proxy_value: "9123 4567" });
    expect(ok).toEqual({ ok: true, value: { company_name: "Apex Aircon", paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567" } });
    const uen = validateBusinessBasics({ company_name: "Apex", paynow_proxy_type: "uen", paynow_proxy_value: "202234567k" });
    expect(uen.ok && uen.value.paynow_proxy_value).toBe("202234567K");
    const bad = validateBusinessBasics({ company_name: "", paynow_proxy_type: "mobile", paynow_proxy_value: "12345" });
    expect(bad.ok).toBe(false);
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["company_name", "paynow_proxy_value"]);
    expect(validateBusinessBasics({ company_name: "A", paynow_proxy_type: "bank", paynow_proxy_value: "x" }).ok).toBe(false);
  });

  it("Singapore numbers only (no +60)", () => {
    expect(validateBusinessBasics({ company_name: "A", paynow_proxy_type: "mobile", paynow_proxy_value: "+60 12 345 6789" }).ok).toBe(false);
  });

  it("a PayNow mobile fills an empty WhatsApp number; a PayNow UEN fills an empty UEN; never overwrites", () => {
    const mobile = { company_name: "A", paynow_proxy_type: "mobile" as const, paynow_proxy_value: "6591234567" };
    const uen = { company_name: "A", paynow_proxy_type: "uen" as const, paynow_proxy_value: "202234567K" };
    expect(impliedFromBasics(mobile, { uen: null, business_whatsapp: null })).toEqual({ business_whatsapp: "6591234567" });
    expect(impliedFromBasics(mobile, { uen: null, business_whatsapp: "6581234567" })).toEqual({});
    expect(impliedFromBasics(uen, { uen: null, business_whatsapp: null })).toEqual({ uen: "202234567K" });
    expect(impliedFromBasics(uen, { uen: "53123456A", business_whatsapp: null })).toEqual({});
  });

  it("Settings: every business field is optional, but filled ones must be valid", () => {
    expect(validateSettingsBusiness({})).toEqual({
      ok: true,
      value: { company_name: null, uen: null, business_whatsapp: null, paynow_proxy_type: null, paynow_proxy_value: null },
    });
    const bad = validateSettingsBusiness({ uen: "nope", business_whatsapp: "123", paynow_proxy_type: "mobile", paynow_proxy_value: "1" });
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["business_whatsapp", "paynow_proxy_value", "uen"]);
  });

  it("the app no longer forces anyone through /onboarding", () => {
    const layout = readFileSync(join(ROOT, "app", "app", "layout.tsx"), "utf8");
    const auth = readFileSync(join(ROOT, "lib", "db", "auth.ts"), "utf8");
    expect(layout).not.toMatch(/onboarding/);
    expect(auth).not.toMatch(/redirect\("\/onboarding"\)/);
  });
});

describe("presets and deposit", () => {
  it("defaults match the migration's column default", () => {
    const json = /default '(\[[\s\S]*?\])'::jsonb/.exec(MIGRATION_0004)?.[1];
    expect(json).toBeTruthy();
    expect(JSON.parse(json!)).toEqual(DEFAULT_PRESETS);
    expect(MIGRATION_0004).toContain(`default ${DEFAULT_DEPOSIT_PERCENT}`);
  });

  it("parsePresets drops junk and falls back to the defaults", () => {
    expect(parsePresets(null)).toEqual(DEFAULT_PRESETS);
    expect(parsePresets([{ name: "", price_cents: 1 }, { name: "X", price_cents: -1 }, { name: "Y", price_cents: 1.5 }])).toEqual(DEFAULT_PRESETS);
    expect(parsePresets([{ name: " Wash ", price_cents: 8000 }, "junk"])).toEqual([{ name: "Wash", price_cents: 8000 }]);
  });

  it("deposit is a percent of the price, rounded to the dollar, integer cents, never above the price", () => {
    expect(depositForPercent(18000, 30)).toBe(5400);
    expect(depositForPercent(18050, 30)).toBe(5400); // S$54.15 -> S$54
    expect(depositForPercent(18350, 30)).toBe(5500); // S$55.05 -> S$55
    expect(depositForPercent(15000, 0)).toBe(0);
    expect(depositForPercent(150, 100)).toBe(150); // S$1.50 at 100% stays S$1.50
    expect(depositForPercent(10_000_000, 100)).toBe(10_000_000);
    expect(depositForPercent(0, 30)).toBe(0);
    expect(depositForPercent(-500, 30)).toBe(0);
    expect(depositForPercent(1000.5, 30)).toBe(0);
    for (let cents = 1; cents < 50_000; cents += 137) {
      const d = depositForPercent(cents, 30);
      // Whole cents, within 0..price, and a whole-dollar amount unless capped at the price itself.
      expect(Number.isInteger(d) && d >= 0 && d <= cents && (d % 100 === 0 || d === cents)).toBe(true);
    }
  });

  it("clampPercent keeps 0 to 100", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(150)).toBe(100);
    expect(clampPercent("abc")).toBe(DEFAULT_DEPOSIT_PERCENT);
    expect(clampPercent(29.6)).toBe(30);
  });

  it("validatePresets: blank rows ignored, prices in dollars, names unique", () => {
    expect(validatePresets([{ name: "Wash", price: "80" }, { name: "", price: "" }, { name: "Install", price: "" }])).toEqual({
      ok: true,
      value: [
        { name: "Wash", price_cents: 8000 },
        { name: "Install", price_cents: 0 },
      ],
    });
    expect(validatePresets([{ name: "", price: "" }]).ok).toBe(false);
    expect(validatePresets([{ name: "Wash", price: "-1" }]).ok).toBe(false);
    expect(validatePresets([{ name: "Wash", price: "abc" }]).ok).toBe(false);
    expect(validatePresets([{ name: "x".repeat(41), price: "1" }]).ok).toBe(false);
    expect(validatePresets([{ name: "Wash", price: "1" }, { name: "wash", price: "2" }]).ok).toBe(false);
  });
});

describe("migration 0004 (PGlite)", () => {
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
  const ME = "55555555-5555-5555-5555-555555555555";
  let db: PGlite;

  async function asMe() {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ME}', false); set role authenticated;`);
  }

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql", "0004_quote_defaults.sql"]) {
      await db.exec(readFileSync(join(ROOT, "supabase", "migrations", f), "utf8"));
    }
    await db.exec(MIGRATION_0004); // safe to re-run
    await db.exec(`insert into auth.users (id, email) values ('${ME}', 'me@example.com');`);
  });
  afterAll(async () => {
    await db.close();
  });

  it("new accounts get a 30% deposit and the six presets", async () => {
    const r = await db.query<{ deposit_percent: number; service_presets: unknown }>(`select deposit_percent, service_presets from public.profiles where id = $1`, [ME]);
    expect(r.rows[0].deposit_percent).toBe(30);
    expect(r.rows[0].service_presets).toEqual(DEFAULT_PRESETS);
  });

  it("the contractor can edit both settings through RLS", async () => {
    await asMe();
    await db.query(`update public.profiles set deposit_percent = 50, service_presets = $1::jsonb where id = $2`, [
      JSON.stringify([{ name: "Wash", price_cents: 9000 }]),
      ME,
    ]);
    const r = await db.query<{ deposit_percent: number }>(`select deposit_percent from public.profiles where id = $1`, [ME]);
    expect(r.rows[0].deposit_percent).toBe(50);
  });

  it("the database rejects bad values even through the raw API", async () => {
    await asMe();
    const bad = [
      `deposit_percent = 101`,
      `deposit_percent = -1`,
      `service_presets = '[]'::jsonb`,
      `service_presets = '{"name":"x"}'::jsonb`,
      `service_presets = '[{"name":"","price_cents":1}]'::jsonb`,
      `service_presets = '[{"name":"x","price_cents":-5}]'::jsonb`,
      `service_presets = '[{"name":"x","price_cents":1.5}]'::jsonb`,
      `service_presets = '[{"name":"x","price_cents":"5"}]'::jsonb`,
      `service_presets = '[{"name":"x","price_cents":10000001}]'::jsonb`,
    ];
    for (const set of bad) {
      await expect(db.exec(`update public.profiles set ${set} where id = '${ME}'`), set).rejects.toThrow();
    }
  });

  it("the grant adds only these two columns: billing stays locked", async () => {
    await asMe();
    await expect(db.exec(`update public.profiles set subscription_status = 'active' where id = '${ME}'`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`update public.profiles set free_jobs_used = 0 where id = '${ME}'`)).rejects.toThrow(/permission denied/);
  });
});
