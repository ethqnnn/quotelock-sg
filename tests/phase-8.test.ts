/**
 * Phase 8 (before outreach): pagination, money buttons that cannot double-confirm, email pacing,
 * the health route and the cron schedule.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DigestRecipient } from "@/lib/db/digest";
import { runDigest, SENDS_PER_SECOND, TIME_BUDGET_MS, type DigestDeps } from "@/lib/digest-run";
import { moneySummary, groupQuotes, needsYou } from "@/lib/pipeline";
import { normalizeQuote } from "@/lib/quote-fields";
import { dueForService, returningQuoteIds } from "@/lib/repeat";
import { retryDelayMs, withRateLimitRetry, type RawResponse } from "@/lib/send-result";
import { applyQuoteAction, JOB_MOVED, staleTapError, type OwnerAction } from "@/lib/status";
import type { Quote, QuoteStatus } from "@/lib/types";
import {
  cursorOf,
  DONE_PAGE_SIZE,
  DONE_STATUSES,
  mergeJobs,
  olderThanFilter,
  OPEN_STATUSES,
  repeatIdsToLoad,
  scanAll,
  SCAN_CHUNK,
  sgMonthStartIso,
  type JobsCursor,
} from "@/lib/working-set";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const DAY = 86_400_000;
const NOW = new Date("2026-12-20T04:00:00Z"); // 12:00 Singapore

// ---------------------------------------------------------------------------
// A big, varied set of jobs for one contractor
// ---------------------------------------------------------------------------
function makeJobs(n: number, seed = 7): Quote[] {
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const statuses: QuoteStatus[] = ["pending", "deposit_claimed", "slot_locked", "unpaid_balance", "completed", "completed", "completed", "cancelled"];
  const out: Quote[] = [];
  for (let i = 0; i < n; i++) {
    const status = statuses[Math.floor(rnd() * statuses.length)];
    const sent = new Date(NOW.getTime() - Math.floor(rnd() * 900) * DAY - Math.floor(rnd() * DAY));
    const done = new Date(sent.getTime() + Math.floor(rnd() * 20) * DAY);
    const iso = (d: Date) => (d.getTime() > NOW.getTime() ? new Date(NOW.getTime() - 3600_000) : d).toISOString();
    // ~300 customers, so many have several jobs.
    const phone = `659${String(1000000 + Math.floor(rnd() * 300)).padStart(7, "0")}`;
    const finished = status === "completed";
    const confirmed = status === "slot_locked" || status === "unpaid_balance" || finished;
    out.push(
      normalizeQuote({
        id: `job${String(i).padStart(6, "0")}xyz`,
        owner_id: "owner",
        customer_name: `Customer ${phone.slice(-3)}`,
        customer_phone: phone,
        service_scope: "Chemical wash",
        proposed_slot: "Sat",
        slot_date: null,
        slot_window: null,
        customer_language: "en",
        total_cents: 18000,
        deposit_cents: rnd() < 0.2 ? 0 : 5000,
        status,
        created_at: iso(sent),
        updated_at: iso(sent),
        sent_at: iso(sent),
        deposit_claimed_at: status === "deposit_claimed" ? iso(sent) : null,
        deposit_confirmed_at: confirmed ? iso(new Date(sent.getTime() + DAY)) : null,
        balance_claimed_at: null,
        job_done_at: status === "unpaid_balance" || finished ? iso(done) : null,
        fully_paid_at: finished ? iso(done) : null,
        warranty_expiry: null,
        invoice_number: `INV-${i}`,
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
        warranty_days: 90,
        service_reminded_at: finished && rnd() < 0.1 ? iso(new Date(NOW.getTime() - Math.floor(rnd() * 60) * DAY)) : null,
      } as unknown as Quote),
    );
  }
  return out;
}

const newest = (a: Quote, b: Quote) => (a.sent_at === b.sent_at ? (a.id < b.id ? 1 : -1) : a.sent_at < b.sent_at ? 1 : -1);

/** What loadMyWorkingSet loads, computed in memory the way its queries select rows. */
function workingSet(all: Quote[], now: Date): Quote[] {
  const sorted = [...all].sort(newest);
  const open = sorted.filter((q) => OPEN_STATUSES.includes(q.status));
  const done = sorted.filter((q) => DONE_STATUSES.includes(q.status)).slice(0, DONE_PAGE_SIZE);
  const start = Date.parse(sgMonthStartIso(now));
  const month = sorted.filter(
    (q) => (q.deposit_confirmed_at && Date.parse(q.deposit_confirmed_at) >= start) || (q.fully_paid_at && Date.parse(q.fully_paid_at) >= start),
  );
  const completed = sorted.filter((q) => q.status === "completed");
  const ids = new Set(repeatIdsToLoad(completed, open, now));
  return mergeJobs(open, done, month, sorted.filter((q) => ids.has(q.id)));
}

describe("pagination: the working set gives every screen the same answer as loading every job", () => {
  const all = makeJobs(2500);
  const ws = workingSet(all, NOW);
  const ids = (list: { id: string }[]) => list.map((q) => q.id).sort();

  it("loads far fewer jobs than exist", () => {
    expect(all.length).toBe(2500);
    expect(ws.length).toBeLessThan(all.length * 0.75);
  });

  it("Repeat business: the same customers are due, with the same latest job", () => {
    const full = dueForService(all, NOW).map((d) => [d.key, d.last.id]);
    const part = dueForService(ws, NOW).map((d) => [d.key, d.last.id]);
    expect(full.length).toBeGreaterThan(5);
    expect(part).toEqual(full);
  });

  it("Returning customer: the same open jobs are marked", () => {
    const full = [...returningQuoteIds(all, NOW)].sort();
    expect(full.length).toBeGreaterThan(5);
    expect([...returningQuoteIds(ws, NOW)].sort()).toEqual(full);
  });

  it("Money: the same totals and lists", () => {
    const a = moneySummary(all, NOW);
    const b = moneySummary(ws, NOW);
    for (const k of ["owedCents", "cameInCents", "depositsThisMonthCents", "balancesPaidThisMonthCents", "dueCents", "overdueCents", "toConfirmCents"] as const) {
      expect(b[k], k).toBe(a[k]);
    }
    expect(ids(b.owed)).toEqual(ids(a.owed));
  });

  it("Needs you, Waiting and Booked: the same jobs", () => {
    expect(ids(needsYou(ws, NOW))).toEqual(ids(needsYou(all, NOW)));
    const ga = groupQuotes(all, NOW);
    const gb = groupQuotes(ws, NOW);
    for (const g of ["action", "waiting", "locked"] as const) expect(ids(gb[g]), g).toEqual(ids(ga[g]));
  });

  it("Done: the newest page now, the rest through Show older jobs, nothing lost or repeated", async () => {
    const done = [...all].filter((q) => DONE_STATUSES.includes(q.status)).sort(newest);
    const seen: string[] = done.slice(0, DONE_PAGE_SIZE).map((q) => q.id);
    let cursor: JobsCursor | null = cursorOf(done[DONE_PAGE_SIZE - 1]);
    while (cursor) {
      const c: JobsCursor = cursor;
      const page = done.filter((q) => q.sent_at < c.sent_at || (q.sent_at === c.sent_at && q.id < c.id)).slice(0, DONE_PAGE_SIZE);
      seen.push(...page.map((q) => q.id));
      cursor = page.length === DONE_PAGE_SIZE ? cursorOf(page[page.length - 1]) : null;
    }
    expect(seen).toEqual(done.map((q) => q.id));
  });
});

describe("pagination: paging through everything (the export)", () => {
  it("pages past Supabase's 1,000-row cap and returns every row once", async () => {
    const all = makeJobs(2345).sort(newest);
    const calls: (JobsCursor | null)[] = [];
    const rows = await scanAll<Quote>(async (after) => {
      calls.push(after);
      const older = after ? all.filter((q) => q.sent_at < after.sent_at || (q.sent_at === after.sent_at && q.id < after.id)) : all;
      return { data: older.slice(0, SCAN_CHUNK), error: null };
    }, 1_000_000);
    expect(rows.map((q) => q.id)).toEqual(all.map((q) => q.id));
    expect(calls).toHaveLength(3);
  });

  it("the export uses it, not one request", () => {
    const route = read("app/api/export/route.ts");
    expect(route).toContain("listAllMyQuotes()");
    expect(route).not.toMatch(/listMyQuotes\(/);
  });

  it("an error stops with a message instead of returning part of the jobs", async () => {
    await expect(scanAll(async () => ({ data: null, error: { message: "boom" } }), 10)).rejects.toThrow(/Could not load your jobs/);
  });

  it("the cursor filter is quoted and refuses odd values", () => {
    expect(olderThanFilter({ sent_at: "2026-12-18T03:04:05.123+00:00", id: "abcDEF123_-x" })).toBe(
      'sent_at.lt."2026-12-18T03:04:05.123+00:00",and(sent_at.eq."2026-12-18T03:04:05.123+00:00",id.lt.abcDEF123_-x)',
    );
    expect(() => olderThanFilter({ sent_at: "2026", id: "a,b" })).toThrow();
    expect(() => olderThanFilter({ sent_at: 'x")', id: "abc" })).toThrow();
  });

  it("the month starts at midnight Singapore time", () => {
    expect(sgMonthStartIso(new Date("2026-11-30T16:30:00Z"))).toBe("2026-12-01T00:00:00+08:00");
    expect(sgMonthStartIso(new Date("2026-12-31T15:59:00Z"))).toBe("2026-12-01T00:00:00+08:00");
  });

  it("no app screen loads every job any more", () => {
    for (const p of ["app/app/page.tsx", "app/app/quotes/page.tsx", "app/app/new/page.tsx", "app/app/money/page.tsx"]) {
      expect(read(p), p).toContain("loadMyWorkingSet(");
    }
    expect(read("lib/db/quotes.ts")).not.toMatch(/export async function listMyQuotes/);
  });
});

// ---------------------------------------------------------------------------
// Money buttons
// ---------------------------------------------------------------------------
describe("money buttons cannot double-confirm", () => {
  const q = (status: QuoteStatus) => ({ status, total_cents: 18000, deposit_cents: 5000, job_done_at: status === "unpaid_balance" ? NOW.toISOString() : null });

  it("a tap counts only for the status its card showed", () => {
    expect(staleTapError("deposit_claimed", "deposit_claimed")).toBeNull();
    expect(staleTapError("pending", "deposit_claimed")).toBe(JOB_MOVED);
    expect(staleTapError("pending", undefined)).toBeNull();
    expect(staleTapError("pending", "paid!")).toBe("Unknown action.");
  });

  it("the stale-tab case: Not received in one tab, then I got it, lock the slot in an older tab", () => {
    // Tab A: Not received. The job goes back to waiting.
    const a = applyQuoteAction(q("deposit_claimed"), "owner_reject_deposit", { actor: "owner", now: NOW });
    expect(a.ok && a.patch.status).toBe("pending");
    // Tab B still shows "says paid". Without the check the lock would go through, because locking is
    // also allowed from waiting:
    expect(applyQuoteAction(q("pending"), "owner_confirm_deposit", { actor: "owner", now: NOW }).ok).toBe(true);
    // With it, the tap is refused because the card showed an older status.
    expect(staleTapError("pending", "deposit_claimed")).toBe(JOB_MOVED);
  });

  it("every money and status button: a second tab acting on an older status is refused", () => {
    const cases: [OwnerAction, QuoteStatus, QuoteStatus][] = [
      ["owner_confirm_deposit", "deposit_claimed", "slot_locked"],
      ["owner_reject_deposit", "deposit_claimed", "pending"],
      ["owner_mark_done", "slot_locked", "unpaid_balance"],
      ["owner_mark_paid", "unpaid_balance", "completed"],
      ["owner_cancel", "pending", "cancelled"],
    ];
    for (const [action, shown, after] of cases) {
      const first = applyQuoteAction(q(shown), action, { actor: "owner", now: NOW });
      expect(first.ok, action).toBe(true);
      expect(first.ok && first.patch.status, action).toBe(after);
      // The second tab showed the same old status; the job is now `after`.
      expect(staleTapError(after, shown), action).toBe(JOB_MOVED);
    }
  });

  it("the server action checks the shown status, then compares-and-sets, and returns the job as it is now", () => {
    const src = read("app/app/actions.ts");
    const fn = src.slice(src.indexOf("export async function ownerQuoteAction"), src.indexOf("export async function chaseQuoteAction"));
    expect(fn).toMatch(/seenStatus\?: QuoteStatus/);
    expect(fn.indexOf("staleTapError(")).toBeLessThan(fn.indexOf("updateMyQuoteStatus("));
    expect(fn).toMatch(/error: JOB_MOVED, \.\.\.\(now \? \{ quote: now \} : \{\}\)/);
    expect(read("lib/db/quotes.ts")).toMatch(/\.eq\("status", expectedStatus\)/);
  });

  it("the card sends the status it shows, blocks a second tap at once, and opens WhatsApp only after success", () => {
    const src = read("components/app/quote-item.tsx");
    expect(src).toContain("ctx.actions.ownerAction(q.id, action, q.status)");
    expect(src).toMatch(/if \(running\.current\) return null;\s+running\.current = true;/);
    for (const fn of ["lockSlot", "notReceived"]) {
      const body = src.slice(src.indexOf(`async function ${fn}()`));
      expect(body.indexOf("if (!updated) return;")).toBeLessThan(body.indexOf("openWhatsApp("));
    }
  });
});

// ---------------------------------------------------------------------------
// Email pacing
// ---------------------------------------------------------------------------
describe("email pacing within Resend's limits", () => {
  const res = (status: number, retryAfter: string | null = null): RawResponse => ({ status, retryAfter, text: async () => "" });

  it("retries a 429 twice at most, waiting as Resend asks (never over 5s)", async () => {
    const sleeps: number[] = [];
    const answers = [res(429, "1"), res(429), res(200)];
    let posts = 0;
    const out = await withRateLimitRetry(async () => answers[posts++], async (ms) => void sleeps.push(ms));
    expect(out.status).toBe(200);
    expect(posts).toBe(3);
    expect(sleeps).toEqual([1000, 2000]);

    posts = 0;
    const always = await withRateLimitRetry(async () => (posts++, res(429, "60")), async () => {});
    expect(always.status).toBe(429);
    expect(posts).toBe(3);
    expect(retryDelayMs("60", 0)).toBe(5000);
  });

  it("does not retry other errors", async () => {
    let posts = 0;
    await withRateLimitRetry(async () => (posts++, res(500)), async () => {});
    expect(posts).toBe(1);
  });

  it("sendEmail goes through the retry with the same idempotency key", () => {
    const src = read("lib/email.ts");
    expect(src).toContain("withRateLimitRetry(");
    expect(src.indexOf("Idempotency-Key")).toBeGreaterThan(src.indexOf("withRateLimitRetry("));
  });

  describe("the digest", () => {
    const DAY_S = "2026-12-20";
    const recipient = (id: string, last: string | null = null): DigestRecipient => ({
      id,
      email: `${id}@example.sg`,
      company_name: `Co ${id}`,
      last_digest_on: last,
      quotes: [{ id: `q-${id}`, customer_name: "Mrs Tan", service_scope: "Wash", total_cents: 18000, deposit_cents: 3000, status: "pending", sent_at: new Date(NOW.getTime() - 30 * 3600_000).toISOString(), chase_count: 0 }],
    });

    let t = 0;
    let sendTimes: number[] = [];
    let claimed: Map<string, string | null>;
    const deps = (sendCost = 0): DigestDeps => ({
      claim: async (id, day) => {
        const cur = claimed.get(id) ?? null;
        if (cur !== null && cur >= day) return false;
        claimed.set(id, day);
        return true;
      },
      release: async (id, day, prev) => void (claimed.get(id) === day && claimed.set(id, prev)),
      send: async () => {
        sendTimes.push(t);
        t += sendCost;
        return "sent";
      },
      log: () => {},
      clock: () => t,
      sleep: async (ms) => void (t += ms),
    });
    beforeEach(() => {
      t = 0;
      sendTimes = [];
      claimed = new Map();
    });

    it(`sends at most ${SENDS_PER_SECOND} a second`, async () => {
      const s = await runDigest({ recipients: Array.from({ length: 20 }, (_, i) => recipient(`c${i}`)), day: DAY_S, now: NOW, siteUrl: "https://x.sg" }, deps());
      expect(s.sent).toBe(20);
      for (let i = SENDS_PER_SECOND; i < sendTimes.length; i++) expect(sendTimes[i] - sendTimes[i - SENDS_PER_SECOND]).toBeGreaterThanOrEqual(1000);
    });

    it("stops at the time budget, reports the rest, and a second run any time later finishes them with no repeats", async () => {
      const all = Array.from({ length: 400 }, (_, i) => recipient(`c${i}`));
      const first = await runDigest({ recipients: all, day: DAY_S, now: NOW, siteUrl: "https://x.sg" }, deps(100));
      expect(first.notReached).toBeGreaterThan(0);
      expect(first.sent + first.notReached).toBe(400);
      expect(t).toBeLessThan(TIME_BUDGET_MS + 1000);

      // The catch-up run (the second cron), whenever it starts: the database says who already got one.
      const firstSent = sendTimes.length;
      t = 0;
      const again = all.map((r) => ({ ...r, last_digest_on: claimed.get(r.id) ?? null }));
      const second = await runDigest({ recipients: again, day: DAY_S, now: NOW, siteUrl: "https://x.sg" }, deps(100));
      expect(second.alreadySent).toBe(first.sent);
      expect(second.sent).toBe(first.notReached);
      expect(sendTimes.length).toBe(firstSent + first.notReached);
    });

    it("a second run with nothing left sends nothing", async () => {
      const all = [recipient("a"), recipient("b")];
      await runDigest({ recipients: all, day: DAY_S, now: NOW, siteUrl: "https://x.sg" }, deps());
      const again = all.map((r) => ({ ...r, last_digest_on: claimed.get(r.id) ?? null }));
      const s = await runDigest({ recipients: again, day: DAY_S, now: NOW, siteUrl: "https://x.sg" }, deps());
      expect(s).toMatchObject({ sent: 0, alreadySent: 2, failed: 0, notReached: 0 });
    });
  });

  it("two daily cron jobs (the Vercel Hobby maximum), both the digest; nothing else is scheduled", () => {
    const crons = (JSON.parse(read("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;
    expect(crons).toHaveLength(2);
    expect(crons.map((c) => c.path.split("?")[0])).toEqual(["/api/cron/digest", "/api/cron/digest"]);
    // Once a day each (minute and hour fixed).
    for (const c of crons) expect(c.schedule).toMatch(/^0 \d{1,2} \* \* \*$/);
  });
});

// ---------------------------------------------------------------------------
// Health route
// ---------------------------------------------------------------------------
describe("health route", () => {
  beforeEach(() => vi.resetModules());

  async function call(result: { error: { message: string } | null } | Error) {
    vi.doMock("@/lib/db/client", () => ({
      createAdminClient: () => ({
        from: () => ({
          select: () => ({
            limit: () => ({
              abortSignal: async () => {
                if (result instanceof Error) throw result;
                return result;
              },
            }),
          }),
        }),
      }),
    }));
    const { GET } = await import("@/app/api/health/route");
    const r = await GET();
    return { status: r.status, body: await r.json(), cache: r.headers.get("cache-control") };
  }

  it("200 when the database answers, with nothing but ok and db", async () => {
    const r = await call({ error: null });
    expect(r).toEqual({ status: 200, body: { ok: true, db: "ok" }, cache: "no-store" });
  });

  it("503 when it does not, and the error never reaches the response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await call({ error: { message: "password authentication failed for user x" } });
    expect(r).toEqual({ status: 503, body: { ok: false, db: "down" }, cache: "no-store" });
    const t = await call(new Error("timeout"));
    expect(t.status).toBe(503);
  });

  it("is never cached or prerendered", () => {
    expect(read("app/api/health/route.ts")).toContain('export const dynamic = "force-dynamic"');
  });
});

// ---------------------------------------------------------------------------
// The smoke load test script's safety rules
// ---------------------------------------------------------------------------
describe("smoke load test safety (scripts/smoke-load.ts)", () => {
  const src = read("scripts/smoke-load.ts");

  it("refuses to start when any profile is not a load-test account", () => {
    expect(src).toMatch(/async function refuseIfRealUsers\(\)/);
    expect(src.indexOf("await refuseIfRealUsers();")).toBeLessThan(src.indexOf("createContractor(i)"));
    expect(src).toContain('const EMAIL_RE = /^loadtest-[a-z0-9]+-\\d{2}@example\\.invalid$/;');
  });

  it("lets only the ADMIN_EMAIL account through, compared inside the database, and never prints it", () => {
    const fn = src.slice(src.indexOf("async function refuseIfRealUsers()"), src.indexOf("function onlyOurs"));
    expect(fn).toContain('.neq("email", adminEmail)');
    expect(fn).toContain('{ count: "exact", head: true }');
    expect(fn).not.toMatch(/select\("[^"]*email/);
    expect(src).not.toMatch(/console\.\w+\([^)]*(adminEmail|ADMIN_EMAIL|\.email)/);
  });

  it("never lists every sign-in account, and every measured row must be a load-test job", () => {
    expect(src).not.toMatch(/listUsers/);
    expect(src).toMatch(/\.like\("email", "loadtest-%@example\.invalid"\)/);
    expect(src).toContain('onlyOurs(r.data, ours, "two-tap race")');
    expect(src).toContain('onlyOurs(r.data as { owner_id?: unknown }[] | null, ours, "dashboard query")');
  });

  it("cleans up in finally, checks nothing is left, and handles the ledger once 0010 exists", () => {
    expect(src).toMatch(/\} finally \{\s+let clean = false;\s+try \{\s+clean = await cleanup\(\);/);
    expect(src).toContain('identityHash("email", normaliseEmail(e), secret)');
    expect(src).toMatch(/Left over: users/);
    // A HEAD request reports a missing table as success, so the ledger check must be a normal read.
    const fn = src.slice(src.indexOf("async function ledgerExists()"), src.indexOf("const createdThisRun"));
    expect(fn).toContain('.from("identity_ledger").select("identity_hash").limit(1)');
    expect(fn).not.toContain("head: true");
  });

  it("never prints keys and never sends email or calls Stripe", () => {
    expect(src).not.toMatch(/console\.\w+\([^)]*(SERVICE_KEY|ANON_KEY|IDENTITY_HASH_SECRET)/);
    expect(src).not.toMatch(/from "[^"]*(stripe|resend|email)[^"]*"|api\.resend\.com|signInWithOtp|inviteUserByEmail|resetPasswordForEmail/i);
  });
});

describe("identity codes (shared by Phase 9 and the scripts)", () => {
  it("Gmail dots and +tags are one mailbox; other domains keep theirs", async () => {
    const { normaliseEmail, identityHash } = await import("@/lib/identity-hash");
    expect(normaliseEmail(" Jo.Tan+quotes@GoogleMail.com ")).toBe("jotan@gmail.com");
    expect(normaliseEmail("jo.tan+x@company.sg")).toBe("jo.tan+x@company.sg");
    const secret = "x".repeat(32);
    expect(identityHash("email", "jotan@gmail.com", secret)).toMatch(/^[0-9a-f]{64}$/);
    expect(identityHash("email", "a", secret)).not.toBe(identityHash("phone", "a", secret));
    expect(() => identityHash("email", "a", "short")).toThrow();
  });
});
