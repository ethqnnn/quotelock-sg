/**
 * Phase 9: one business, one set of 10 free jobs. The database side (grants, the trigger, link_identity
 * under row locks) is tested in tests/rls.test.ts against the real migration. This file tests the
 * rules, the server code that uses the ledger, the sign-up paths and the wording.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { identityHash, normaliseEmail } from "@/lib/identity-hash";
import { DISPOSABLE_EMAIL, IDENTITY_TAKEN, identifiersOf, isDisposableEmail, UEN_TAKEN_NOTE } from "@/lib/identity-rules";
import { dict, LANGS } from "@/lib/i18n";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const SECRET = "test-secret-".padEnd(44, "x");

const base = { email: null, uen: null, uen_verified: false, paynow_proxy_type: null, paynow_proxy_value: null, business_whatsapp: null };

describe("what counts as the same business", () => {
  it("email: Gmail dots and +tags are one mailbox", () => {
    const a = identityHash("email", normaliseEmail("Jo.Tan+quotes@gmail.com"), SECRET);
    const b = identityHash("email", normaliseEmail("jotan@googlemail.com"), SECRET);
    expect(a).toBe(b);
    expect(identityHash("email", normaliseEmail("jo.tan@company.sg"), SECRET)).not.toBe(identityHash("email", normaliseEmail("jotan@company.sg"), SECRET));
  });

  it("phones: the PayNow mobile and the WhatsApp number are one kind, each once", () => {
    const ids = identifiersOf({ ...base, paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567", business_whatsapp: "6591234567" });
    expect(ids).toEqual([{ kind: "phone", value: "6591234567" }]);
    const two = identifiersOf({ ...base, paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567", business_whatsapp: "6581234567" });
    expect(two.map((i) => i.value)).toEqual(["6591234567", "6581234567"]);
  });

  it("UEN: only the business UEN, and only once it has passed the ACRA lookup", () => {
    expect(identifiersOf({ ...base, uen: "202234567K", uen_verified: false })).toEqual([]);
    expect(identifiersOf({ ...base, uen: "202234567K", uen_verified: true })).toEqual([{ kind: "uen", value: "202234567K" }]);
    // A PayNow UEN different from the verified business UEN is not held.
    const p = identifiersOf({ ...base, uen: "202234567K", uen_verified: true, paynow_proxy_type: "uen", paynow_proxy_value: "53123456A" });
    expect(p).toEqual([{ kind: "uen", value: "202234567K" }]);
  });

  it("throwaway email domains are recognised; ordinary ones are not", () => {
    expect(isDisposableEmail("x@mailinator.com")).toBe(true);
    expect(isDisposableEmail("X@YOPMAIL.COM")).toBe(true);
    expect(isDisposableEmail("jo@gmail.com")).toBe(false);
    expect(isDisposableEmail("jo@apexaircon.sg")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The server code, against an in-memory stand-in for the database
// ---------------------------------------------------------------------------
type Row = Record<string, unknown>;
interface FakeDb {
  profiles: Row[];
  identity_ledger: Row[];
  quotes: Row[];
  events: Row[];
  deletedUsers: string[];
  rpcCalls: number;
}

function fakeClient(db: FakeDb) {
  function builder(table: keyof FakeDb) {
    const filters: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    let head = false;
    const rows = () => (db[table] as Row[]).filter((r) => filters.every((f) => f(r)));
    const run = () => {
      if (patch) {
        for (const r of rows()) Object.assign(r, patch);
        return { data: null, error: null };
      }
      const data = rows();
      return { data: head ? null : data, error: null, count: data.length };
    };
    const b = {
      select: (_c?: string, o?: { head?: boolean }) => ((head = Boolean(o?.head)), b),
      update: (p: Row) => ((patch = p), b),
      insert: (r: Row) => ((db[table] as Row[]).push(r), b),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), b),
      in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), b),
      not: (c: string, op: string, v: string | null) => {
        if (op === "is") filters.push((r) => r[c] !== null && r[c] !== undefined);
        else filters.push((r) => !String(v).slice(1, -1).split(",").includes(String(r[c])));
        return b;
      },
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (res: (v: unknown) => unknown) => res(run()),
    };
    return b;
  }
  return {
    from: (t: keyof FakeDb) => builder(t),
    // The same rules as public.link_identity in migration 0010.
    rpc: async (_fn: string, a: { p_profile: string; p_hash: string; p_kind: string }) => {
      db.rpcCalls++;
      const p = db.profiles.find((x) => x.id === a.p_profile);
      if (!p) return { data: "no_profile", error: null };
      if (p.identity_exempt) return { data: "exempt", error: null };
      if (a.p_kind === "uen" && !p.uen_verified) return { data: "unverified", error: null };
      let row = db.identity_ledger.find((r) => r.identity_hash === a.p_hash);
      if (!row) db.identity_ledger.push((row = { identity_hash: a.p_hash, kind: a.p_kind, profile_id: a.p_profile, free_jobs_used: 0 }));
      if (row.profile_id && row.profile_id !== a.p_profile) return { data: "taken", error: null };
      row.profile_id = a.p_profile;
      const mine = db.identity_ledger.filter((r) => r.profile_id === a.p_profile);
      const max = Math.max(Number(p.free_jobs_used), ...mine.map((r) => Number(r.free_jobs_used)));
      p.free_jobs_used = max;
      for (const r of mine) r.free_jobs_used = max;
      return { data: "linked", error: null };
    },
    auth: { admin: { deleteUser: async (id: string) => (db.deletedUsers.push(id), { error: null }) } },
  };
}

let db: FakeDb;
async function load() {
  vi.resetModules();
  vi.doMock("server-only", () => ({}));
  vi.doMock("@/lib/db/client", () => ({ createAdminClient: () => fakeClient(db) }));
  vi.stubEnv("IDENTITY_HASH_SECRET", SECRET);
  vi.stubEnv("ADMIN_EMAIL", "owner@slotlocksg.com");
  return import("@/lib/db/identity");
}
const profile = (id: string, extra: Row = {}): Row => ({
  id,
  created_at: "2026-01-01T00:00:00Z",
  ...base,
  email: `${id}@example.sg`,
  free_jobs_used: 0,
  identity_exempt: false,
  ...extra,
});
const phoneHash = (v: string) => identityHash("phone", v, SECRET);
const uenHash = (v: string) => identityHash("uen", v, SECRET);

describe("saving PayNow, UEN and WhatsApp (lib/db/identity.ts)", () => {
  beforeEach(() => {
    db = { profiles: [profile("alice"), profile("bob")], identity_ledger: [], quotes: [], events: [], deletedUsers: [], rpcCalls: 0 };
  });

  it("account B cannot save a phone number account A holds, in either field, and nothing is saved", async () => {
    const { saveMyIdentityFields } = await load();
    expect(await saveMyIdentityFields("alice", { paynow_proxy_type: "mobile", paynow_proxy_value: "6591234567" })).toEqual({ ok: true });
    for (const fields of [{ paynow_proxy_type: "mobile" as const, paynow_proxy_value: "6591234567" }, { business_whatsapp: "6591234567" }]) {
      const r = await saveMyIdentityFields("bob", fields);
      expect(r).toEqual({ ok: false, error: IDENTITY_TAKEN });
    }
    const bob = db.profiles.find((p) => p.id === "bob")!;
    expect([bob.paynow_proxy_value, bob.business_whatsapp]).toEqual([null, null]);
  });

  it("the refusal says nothing about the other account", () => {
    for (const leak of ["alice", "@example", "6591234567", "9123"]) expect(IDENTITY_TAKEN).not.toContain(leak);
    expect(IDENTITY_TAKEN).toContain("support@slotlocksg.com");
  });

  it("an unverified UEN on one account does not block another account saving it", async () => {
    const { saveMyIdentityFields } = await load();
    expect(await saveMyIdentityFields("alice", { uen: "202234567K" })).toEqual({ ok: true });
    expect(db.identity_ledger).toEqual([]);
    expect(await saveMyIdentityFields("bob", { uen: "202234567K" })).toEqual({ ok: true });
  });

  it("a verified UEN held by one account blocks it as another's business UEN or PayNow UEN", async () => {
    db.identity_ledger.push({ identity_hash: uenHash("202234567K"), kind: "uen", profile_id: "alice", free_jobs_used: 3 });
    const { saveMyIdentityFields } = await load();
    expect(await saveMyIdentityFields("bob", { uen: "202234567K" })).toEqual({ ok: false, error: IDENTITY_TAKEN });
    expect(await saveMyIdentityFields("bob", { paynow_proxy_type: "uen", paynow_proxy_value: "202234567K" })).toEqual({ ok: false, error: IDENTITY_TAKEN });
  });

  it("a verified UEN that turns out to be held elsewhere is stored as unverified, with a note", async () => {
    db.identity_ledger.push({ identity_hash: uenHash("202234567K"), kind: "uen", profile_id: "alice", free_jobs_used: 0 });
    Object.assign(db.profiles[1], { uen: "202234567K", uen_verified: true, uen_verified_name: "APEX" });
    const { holdVerifiedUen } = await load();
    expect(await holdVerifiedUen("bob", "202234567K")).toBe("taken");
    expect(db.profiles[1].uen_verified).toBe(false);
    expect(read("app/app/settings/actions.ts")).toContain('r.status === "taken"\n        ? UEN_TAKEN_NOTE');
    expect(UEN_TAKEN_NOTE).not.toMatch(/alice|@example/);
  });

  it("changing the number releases the old one, and the count stays", async () => {
    const { saveMyIdentityFields } = await load();
    await saveMyIdentityFields("alice", { business_whatsapp: "6591234567" });
    db.identity_ledger[0].free_jobs_used = 6;
    db.profiles[0].free_jobs_used = 6;
    await saveMyIdentityFields("alice", { business_whatsapp: "6581234567" });
    const old = db.identity_ledger.find((r) => r.identity_hash === phoneHash("6591234567"))!;
    const now = db.identity_ledger.find((r) => r.identity_hash === phoneHash("6581234567"))!;
    expect(old.profile_id).toBeNull();
    expect(old.free_jobs_used).toBe(6);
    expect(now).toMatchObject({ profile_id: "alice", free_jobs_used: 6 });
  });

  it("the admin account (ADMIN_EMAIL) is marked exempt and skips every check", async () => {
    db.profiles.push(profile("owner", { email: "Owner@SlotLockSG.com" }));
    db.identity_ledger.push({ identity_hash: phoneHash("6591234567"), kind: "phone", profile_id: "alice", free_jobs_used: 10 });
    const { ensureIdentity, saveMyIdentityFields } = await load();
    expect(await ensureIdentity("owner")).toEqual({ ok: true, email: "exempt", taken: [] });
    expect(db.profiles.find((p) => p.id === "owner")!.identity_exempt).toBe(true);
    expect(await saveMyIdentityFields("owner", { business_whatsapp: "6591234567" })).toEqual({ ok: true });
    expect(db.rpcCalls).toBe(0);
  });

  it("without IDENTITY_HASH_SECRET, registering fails closed (no free quotes), and says so in the log", async () => {
    const mod = await load();
    vi.stubEnv("IDENTITY_HASH_SECRET", "");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await mod.ensureIdentity("alice")).toEqual({ ok: false, taken: [] });
    expect(String(err.mock.calls[0])).toMatch(/IDENTITY_HASH_SECRET/);
    err.mockRestore();
  });
});

describe("sign-in registers the email; the Gmail-variant message is for sign-up only", () => {
  beforeEach(() => {
    db = { profiles: [profile("alice", { email: "jotan@gmail.com" })], identity_ledger: [], quotes: [], events: [], deletedUsers: [], rpcCalls: 0 };
  });

  it("a real sign-in registers the email, so the user is never stuck at Send", async () => {
    const { registerAtSignIn } = await load();
    expect(await registerAtSignIn("alice")).toBe("ok");
    expect(db.identity_ledger).toEqual([expect.objectContaining({ kind: "email", profile_id: "alice" })]);
  });

  it("a brand-new account on a Gmail variant of an existing one is removed and sent to its own page", async () => {
    const now = new Date("2026-12-20T10:00:00Z");
    db.profiles.push(profile("dup", { email: "Jo.Tan+2@gmail.com", created_at: "2026-12-20T09:58:00Z" }));
    const { registerAtSignIn } = await load();
    await registerAtSignIn("alice", now);
    expect(await registerAtSignIn("dup", now)).toBe("duplicate_signup");
    expect(db.deletedUsers).toEqual(["dup"]);
  });

  it("an existing account is never deleted, even if its email is held elsewhere", async () => {
    db.profiles.push(profile("old", { email: "jo.tan@gmail.com", created_at: "2026-01-01T00:00:00Z" }));
    const { registerAtSignIn } = await load();
    await registerAtSignIn("alice");
    expect(await registerAtSignIn("old", new Date("2026-12-20T10:00:00Z"))).toBe("ok");
    expect(db.deletedUsers).toEqual([]);
  });

  it("the confirm route registers before redirecting, and the message lives only on /account-exists", () => {
    const route = read("app/auth/confirm/route.ts");
    expect(route.indexOf("registerAtSignIn(userId)")).toBeLessThan(route.indexOf("NextResponse.redirect(new URL(next, origin))"));
    expect(route).toContain('NextResponse.redirect(new URL("/account-exists", origin))');
    for (const f of ["app/login/login-screen.tsx", "app/login/login-form.tsx", "app/login/actions.ts", "app/login/page.tsx"]) {
      const src = read(f);
      expect(src, f).not.toMatch(/accountExists|another form of this Gmail/);
    }
    for (const l of LANGS) expect(JSON.stringify(dict(l).login)).not.toMatch(/Gmail/);
    expect(read("app/account-exists/account-exists-screen.tsx")).toContain("t.accountExists");
  });

  it("throwaway domains cannot sign up, but an existing account on one still gets its link", () => {
    const src = read("app/login/actions.ts");
    expect(src).toContain("shouldCreateUser: !disposable");
    expect(src).toContain("message: DISPOSABLE_EMAIL");
  });
});

describe("wiring", () => {
  it("Settings and the business sheet save the four columns through the ledger check", () => {
    expect(read("app/app/settings/actions.ts")).toContain("await saveMyProfile({");
    expect(read("app/app/actions.ts")).toContain("await saveMyProfile({ ...v.value, ...implied })");
    const profiles = read("lib/db/profiles.ts");
    expect(profiles).toMatch(/updateMyProfile[\s\S]*IDENTITY_COLUMNS[\s\S]*throw new Error/);
  });

  it("Send registers the email and retries once when the database asks for it", () => {
    const src = read("app/app/actions.ts");
    expect(src).toMatch(/IdentityNotReadyError\)\) throw e;[\s\S]*ensureIdentity\(user\.id\)[\s\S]*quote = await createQuote/);
  });

  it("the secret is server-only, scanned for, and documented by name only", () => {
    expect(read("lib/server-env.ts")).toContain('required("IDENTITY_HASH_SECRET"');
    expect(read("scripts/check-client-bundle.mjs")).toContain('"IDENTITY_HASH_SECRET"');
    expect(read(".env.example")).toMatch(/^IDENTITY_HASH_SECRET=$/m);
  });

  it("the Privacy page explains the coded details and gives the privacy address", () => {
    const src = read("app/privacy/page.tsx");
    expect(src).toContain("one-way coded version of your sign-up email");
    expect(src).toContain("We keep it after you delete your account, only for this purpose");
    expect(src).toMatch(/Questions about this[\s\S]*PRIVACY_EMAIL/);
  });

  it("every new message is translated", () => {
    for (const lang of ["zh", "ms", "ta"] as const) {
      for (const m of [IDENTITY_TAKEN, UEN_TAKEN_NOTE, DISPOSABLE_EMAIL]) expect(dict(lang).server[m], `${lang}: ${m}`).toBeTruthy();
    }
  });

  it("the scripts never print the secret or the service key", () => {
    for (const f of ["scripts/identity-env.ts", "scripts/identity-backfill.ts", "scripts/identity-support.ts"]) {
      expect(read(f), f).not.toMatch(/console\.\w+\([^)]*(secret|SERVICE_ROLE|IDENTITY_HASH_SECRET)/i);
    }
  });
});
