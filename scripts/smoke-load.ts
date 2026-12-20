/**
 * Short smoke load test against the real Supabase project (Phase 8), on fake prefixed data that is
 * deleted afterwards.
 *
 *   npm run build && npx next start --port 3126     # one terminal (reads .env.local)
 *   npx tsx scripts/smoke-load.ts                   # another; SMOKE_BASE_URL defaults to http://localhost:3126
 *   npx tsx scripts/smoke-load.ts --cleanup-only    # only delete leftovers of earlier runs
 *
 * Safety rules:
 *   - Refuses to start if the database has any profile that is neither one of ours nor the ADMIN_EMAIL
 *     account (compared inside the database; no email is read or printed), so it can only run before
 *     launch. The admin account is never read, changed or deleted, and no measurement can include it:
 *     every query is scoped to this run's fake accounts, and every row seen is checked to be ours.
 *   - Fake contractors are loadtest-<run>-NN@example.invalid (.invalid can never receive mail). They
 *     are created with the admin API and signed in with a token, so no email is sent. They are made
 *     "paid" in the database only; Stripe is never called.
 *   - Cleanup runs even when the test fails, and checks that nothing with the prefix is left. If the
 *     identity ledger (migration 0010) exists, it also deletes the ledger rows of the fake emails (it
 *     computes their codes itself with IDENTITY_HASH_SECRET) and checks they are gone.
 *   - Never prints keys or real users' details.
 *
 * What it measures:
 *   1. Creating jobs through each contractor's own login (the free-plan trigger and RLS run for real).
 *   2. The dashboard's queries (lib/db/quotes.ts loadMyWorkingSet), one contractor at a time and all at once.
 *   3. The customer page /q/<id> under N simultaneous visitors for S seconds, against a local build.
 *   4. Two taps at once on "I got it, lock the slot": exactly one may change each job.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { generatePublicId } from "../lib/ids";
import { identityHash, normaliseEmail } from "../lib/identity-hash";
import { DONE_PAGE_SIZE, DONE_STATUSES, OPEN_STATUSES, REPEAT_COLUMNS, SCAN_CHUNK, sgMonthStartIso } from "../lib/working-set";

// ---------- env (values never printed) ----------
for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set.`);
  return v;
};
const SUPABASE_URL = need("NEXT_PUBLIC_SUPABASE_URL");
const ANON_KEY = need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE_KEY = need("SUPABASE_SERVICE_ROLE_KEY");
const BASE = (process.env.SMOKE_BASE_URL || "http://localhost:3126").replace(/\/+$/, "");

const args = new Map<string, string | undefined>(
  process.argv.slice(2).map((a): [string, string | undefined] => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v];
  }),
);
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const CONTRACTORS = num("contractors", 20);
const JOBS = num("jobs", 50);
const SECONDS = num("seconds", 30);
const CONCURRENCY = num("concurrency", 20);

const RUN = Date.now().toString(36);
const EMAIL_RE = /^loadtest-[a-z0-9]+-\d{2}@example\.invalid$/;
const emailOf = (i: number) => `loadtest-${RUN}-${String(i).padStart(2, "0")}@example.invalid`;
const NAME_PREFIX = "LOADTEST";

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const anonClient = () => createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// ---------- helpers ----------
const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
};
const stats = (xs: number[]) => ({ n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95), max: pct(xs, 100) });
async function timed<T>(f: () => PromiseLike<T>): Promise<[T, number]> {
  const t = performance.now();
  const r = await f();
  return [r, performance.now() - t];
}
function check<T extends { error: { message: string } | null }>(r: T, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
}

async function ledgerExists(): Promise<boolean> {
  // A normal read, not a HEAD request: HEAD reports a missing table as 204 with no error.
  const { error } = await admin.from("identity_ledger").select("identity_hash").limit(1);
  if (!error) return true;
  if (/does not exist|could not find the table|schema cache/i.test(error.message)) return false;
  throw new Error(`Could not check for the identity ledger: ${error.message}`);
}

/** This run's fake accounts, kept even if a profile row is missing, so cleanup still finds them. */
const createdThisRun = new Map<string, string>();

/**
 * Fake accounts, found by their prefix inside the database (profiles mirror auth users one to one),
 * so no other account's row is ever returned.
 */
async function fakeAccounts(): Promise<{ id: string; email: string }[]> {
  const { data, error } = await admin.from("profiles").select("id, email").like("email", "loadtest-%@example.invalid");
  if (error) throw new Error(`list fake accounts: ${error.message}`);
  const found = new Map<string, string>(createdThisRun);
  for (const p of data ?? []) if (EMAIL_RE.test(p.email ?? "")) found.set(p.id as string, p.email as string);
  return [...found].map(([id, email]) => ({ id, email }));
}

// ---------- safety check ----------
/**
 * Runs only if every profile is a load-test account or the ADMIN_EMAIL account. The comparison runs
 * inside the database: only counts come back, so no email (real or admin) is read into the script or
 * printed, and the admin account is never touched.
 */
async function refuseIfRealUsers() {
  const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  let others = admin.from("profiles").select("id", { count: "exact", head: true }).not("email", "like", "loadtest-%@example.invalid");
  if (adminEmail) others = others.neq("email", adminEmail);
  const noEmail = admin.from("profiles").select("id", { count: "exact", head: true }).is("email", null);
  const [a, b] = await Promise.all([others, noEmail]);
  if (a.error || b.error) throw new Error(`Could not count profiles: ${(a.error ?? b.error)!.message}`);
  const real = (a.count ?? 0) + (b.count ?? 0);
  if (real > 0) {
    console.error(`Refusing to start: the database has ${real} profile(s) that are neither load-test accounts nor the admin account.`);
    process.exit(2);
  }
}

/** Every row a measurement sees must belong to this run's fake contractors (never the admin account). */
function onlyOurs(rows: { owner_id?: unknown }[] | null, ours: Set<string>, what: string) {
  for (const r of rows ?? []) {
    if (typeof r.owner_id !== "string" || !ours.has(r.owner_id)) throw new Error(`${what}: saw a job that is not a load-test job.`);
  }
}

// ---------- cleanup ----------
async function cleanup(): Promise<boolean> {
  const users = await fakeAccounts();
  const ids = users.map((u) => u.id);
  const emails = users.map((u) => u.email);
  let quoteIds: string[] = [];
  if (ids.length) {
    const q = check(await admin.from("quotes").select("id").in("owner_id", ids), "list fake quotes");
    quoteIds = (q.data ?? []).map((r) => r.id as string);
    for (let i = 0; i < quoteIds.length; i += 200) check(await admin.from("events").delete().in("quote_id", quoteIds.slice(i, i + 200)), "delete quote events");
    check(await admin.from("events").delete().in("user_id", ids), "delete user events");
  }

  const ledger = await ledgerExists();
  let hashes: string[] = [];
  if (ledger) {
    const secret = process.env.IDENTITY_HASH_SECRET;
    if (!secret) throw new Error("The identity ledger exists but IDENTITY_HASH_SECRET is not set, so the fake emails' ledger rows cannot be found.");
    hashes = emails.map((e) => identityHash("email", normaliseEmail(e), secret));
    if (hashes.length) check(await admin.from("identity_ledger").delete().in("identity_hash", hashes), "delete ledger rows");
    if (ids.length) check(await admin.from("identity_ledger").delete().in("profile_id", ids), "delete ledger rows by account");
  }

  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && !/not found/i.test(error.message)) throw new Error(`deleteUser: ${error.message}`);
  }

  // Verify nothing is left.
  // Each deleted id must be gone from auth (getUserById on our own ids only).
  let leftUsers = 0;
  for (const id of ids) {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data?.user) leftUsers++;
  }
  const leftProfiles = check(await admin.from("profiles").select("id", { count: "exact", head: true }).like("email", "loadtest-%@example.invalid"), "count profiles").count ?? 0;
  const leftQuotes = check(await admin.from("quotes").select("id", { count: "exact", head: true }).like("customer_name", `${NAME_PREFIX}%`), "count quotes").count ?? 0;
  const leftEvents = ids.length ? (check(await admin.from("events").select("id", { count: "exact", head: true }).in("user_id", ids), "count events").count ?? 0) : 0;
  const leftLedger =
    ledger && hashes.length ? (check(await admin.from("identity_ledger").select("identity_hash", { count: "exact", head: true }).in("identity_hash", hashes), "count ledger").count ?? 0) : 0;
  const clean = leftUsers + leftProfiles + leftQuotes + leftEvents + leftLedger === 0;
  console.log(
    `Cleanup: deleted ${ids.length} fake account(s), ${quoteIds.length} job(s)${ledger ? `, ${hashes.length} ledger email code(s)` : ""}. ` +
      `Left over: users ${leftUsers}, profiles ${leftProfiles}, jobs ${leftQuotes}, events ${leftEvents}${ledger ? `, ledger rows ${leftLedger}` : " (no ledger table yet)"}. ${clean ? "CLEAN" : "NOT CLEAN"}`,
  );
  return clean;
}

// ---------- setup ----------
interface Contractor {
  id: string;
  email: string;
  client: SupabaseClient;
}

async function createContractor(i: number): Promise<Contractor> {
  const email = emailOf(i);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`createUser: ${created.error?.message}`);
  createdThisRun.set(created.data.user.id, email);
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw new Error(`generateLink: ${link.error.message}`);
  const client = anonClient();
  const v = await client.auth.verifyOtp({ type: "email", token_hash: link.data.properties.hashed_token });
  if (v.error) throw new Error(`verifyOtp: ${v.error.message}`);
  return { id: created.data.user.id, email, client };
}

const sgDay = (offsetDays: number) => new Date(Date.now() + 8 * 3600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);

async function seedJobs(c: Contractor, n: number, insertTimes: number[]) {
  const rows = Array.from({ length: n }, (_, k) => ({
    id: generatePublicId(),
    owner_id: c.id,
    customer_name: `${NAME_PREFIX} Customer ${k}`,
    customer_phone: `659${String(1000000 + ((k * 7919 + c.id.charCodeAt(0)) % 8999999)).padStart(7, "0")}`,
    service_scope: "Aircon Chemical Wash",
    proposed_slot: "Sat",
    slot_date: sgDay(k % 14),
    slot_window: (["am", "pm", "eve"] as const)[k % 3],
    total_cents: 18000,
    deposit_cents: 5000,
  }));
  // One request per job, like the app's Send.
  for (const r of rows) {
    const [res, ms] = await timed(() => c.client.from("quotes").insert(r).select("id").single());
    check(res, "insert quote");
    insertTimes.push(ms);
  }
  const ids = rows.map((r) => r.id);
  const now = new Date().toISOString();
  const pick = (from: number, to: number) => ids.filter((_, k) => k % 10 >= from && k % 10 <= to);
  check(await c.client.from("quotes").update({ status: "deposit_claimed", deposit_claimed_at: now }).in("id", pick(4, 5)), "claim");
  check(await c.client.from("quotes").update({ status: "slot_locked", deposit_confirmed_at: now }).in("id", pick(6, 9)), "lock");
  check(await c.client.from("quotes").update({ status: "unpaid_balance", job_done_at: now }).in("id", pick(8, 8)), "done");
  check(await c.client.from("quotes").update({ status: "completed", job_done_at: now, fully_paid_at: now }).in("id", pick(9, 9)), "paid");
  return ids;
}

// ---------- measurements ----------
/** The same queries as loadMyWorkingSet({ repeat: true }). */
async function dashboardLoad(c: Contractor, ours: Set<string>): Promise<number> {
  const mine = (cols = "*") => c.client.from("quotes").select(cols).eq("owner_id", c.id);
  const [, ms] = await timed(async () => {
    const start = sgMonthStartIso(new Date());
    const [open, done, month, completed] = await Promise.all([
      mine().in("status", [...OPEN_STATUSES]).order("sent_at", { ascending: false }).order("id", { ascending: false }).limit(SCAN_CHUNK),
      c.client.from("quotes").select("*", { count: "exact" }).eq("owner_id", c.id).in("status", [...DONE_STATUSES]).order("sent_at", { ascending: false }).limit(DONE_PAGE_SIZE),
      mine().or(`deposit_confirmed_at.gte."${start}",fully_paid_at.gte."${start}"`).limit(SCAN_CHUNK),
      mine(REPEAT_COLUMNS).eq("status", "completed").order("sent_at", { ascending: false }).limit(SCAN_CHUNK),
    ]);
    for (const r of [open, done, month, completed]) check(r, "dashboard query");
    for (const r of [open, done, month]) onlyOurs(r.data as { owner_id?: unknown }[] | null, ours, "dashboard query");
  });
  return ms;
}

async function customerPageLoad(ids: string[]): Promise<{ ok: number; errors: number; statuses: Record<string, number>; times: number[] } | null> {
  try {
    await fetch(`${BASE}/`, { signal: AbortSignal.timeout(5000) });
  } catch {
    console.log(`Customer page test skipped: no app at ${BASE}.`);
    return null;
  }
  const times: number[] = [];
  const statuses: Record<string, number> = {};
  let ok = 0;
  let errors = 0;
  const end = Date.now() + SECONDS * 1000;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async (_, w) => {
      let i = w;
      while (Date.now() < end) {
        const id = ids[i++ % ids.length];
        try {
          // Timed to the last byte: the page streams its loading shell first, so headers alone say little.
          const [[res, body], ms] = await timed(async () => {
            const r = await fetch(`${BASE}/q/${id}`, { signal: AbortSignal.timeout(15000) });
            return [r, await r.text()] as const;
          });
          if (res.status === 200 && !body.includes("Aircon Chemical Wash")) {
            errors++;
            continue;
          }
          statuses[res.status] = (statuses[res.status] ?? 0) + 1;
          if (res.status === 200) {
            ok++;
            times.push(ms);
          } else errors++;
        } catch {
          errors++;
        }
      }
    }),
  );
  return { ok, errors, statuses, times };
}

async function twoTapRaces(cs: Contractor[], ours: Set<string>): Promise<{ jobs: number; exactlyOne: number }> {
  let exactlyOne = 0;
  let jobs = 0;
  await Promise.all(
    cs.map(async (c) => {
      const r = check(await c.client.from("quotes").select("id, owner_id").eq("owner_id", c.id).eq("status", "deposit_claimed").limit(1), "find claimed job");
      onlyOurs(r.data, ours, "two-tap race");
      const id = r.data?.[0]?.id as string | undefined;
      if (!id) return;
      jobs++;
      const tap = () =>
        c.client
          .from("quotes")
          .update({ status: "slot_locked", deposit_confirmed_at: new Date().toISOString() })
          .eq("id", id)
          .eq("owner_id", c.id)
          .eq("status", "deposit_claimed")
          .select("id")
          .maybeSingle();
      const [a, b] = await Promise.all([tap(), tap()]);
      check(a, "tap");
      check(b, "tap");
      if (Number(Boolean(a.data)) + Number(Boolean(b.data)) === 1) exactlyOne++;
    }),
  );
  return { jobs, exactlyOne };
}

// ---------- main ----------
async function main() {
  if (args.has("cleanup-only")) {
    process.exit((await cleanup()) ? 0 : 1);
  }
  await refuseIfRealUsers();
  console.log(`Run ${RUN}: ${CONTRACTORS} fake contractors x ${JOBS} jobs, customer page ${CONCURRENCY} at once for ${SECONDS}s against ${BASE}.`);

  let failed = false;
  try {
    const cs: Contractor[] = [];
    for (let i = 0; i < CONTRACTORS; i++) cs.push(await createContractor(i));
    check(
      await admin.from("profiles").update({ subscription_status: "active", company_name: `${NAME_PREFIX} Aircon` }).in("id", cs.map((c) => c.id)),
      "mark fake contractors paid",
    );

    const insertTimes: number[] = [];
    const t0 = performance.now();
    const jobIds = (await Promise.all(cs.map((c) => seedJobs(c, JOBS, insertTimes)))).flat();
    const seedSeconds = (performance.now() - t0) / 1000;

    const ours = new Set(cs.map((c) => c.id));
    const oneAtATime: number[] = [];
    for (const c of cs) oneAtATime.push(await dashboardLoad(c, ours));
    const allAtOnce: number[] = [];
    for (let round = 0; round < 3; round++) allAtOnce.push(...(await Promise.all(cs.map((c) => dashboardLoad(c, ours)))));

    const page = await customerPageLoad(jobIds);
    const races = await twoTapRaces(cs, ours);

    console.log("\nResults (milliseconds):");
    console.log(`  Jobs created through contractors' logins: ${jobIds.length} in ${seedSeconds.toFixed(1)}s (20 contractors at once). Per job: ${JSON.stringify(stats(insertTimes))}`);
    console.log(`  Dashboard queries, one contractor at a time: ${JSON.stringify(stats(oneAtATime))}`);
    console.log(`  Dashboard queries, all ${CONTRACTORS} at once (3 rounds): ${JSON.stringify(stats(allAtOnce))}`);
    if (page) {
      console.log(
        `  Customer page, ${CONCURRENCY} at once for ${SECONDS}s: ${page.ok} loaded (${(page.ok / SECONDS).toFixed(1)}/s), ${page.errors} errors, statuses ${JSON.stringify(page.statuses)}. ${JSON.stringify(stats(page.times))}`,
      );
      if (page.errors > 0) failed = true;
    }
    console.log(`  Two taps at once on "I got it, lock the slot": ${races.exactlyOne} of ${races.jobs} jobs changed exactly once.`);
    if (races.exactlyOne !== races.jobs) failed = true;
  } catch (e) {
    failed = true;
    console.error("Load test failed:", e instanceof Error ? e.message : e);
  } finally {
    let clean = false;
    try {
      clean = await cleanup();
    } catch (e) {
      console.error("CLEANUP FAILED:", e instanceof Error ? e.message : e, "\nRun: npx tsx scripts/smoke-load.ts --cleanup-only");
    }
    if (!clean) failed = true;
  }
  process.exit(failed ? 1 : 0);
}

void main();
