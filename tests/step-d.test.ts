/** Design Step D: the 24-hour hold, moving the slot, and payment screenshots. */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  availabilityFor,
  canSendProof,
  checkReslot,
  HOLD_MS,
  MAX_MOVES,
  recentlyMoved,
  reslotMessage,
  RESLOT_MESSAGES,
  sniffImageType,
} from "@/lib/customer-slot";
import { createDemoStore, freshDemoState, DEMO_STORAGE_KEY, type KeyValueStorage } from "@/lib/demo-storage";
import { quoteGroup } from "@/lib/pipeline";
import { reencodeProof } from "@/lib/proof-image";
import { parseDemoParams } from "@/lib/prospects";

const DEFAULT_DEMO_PARAMS = parseDemoParams({});
import { boardBookings, boardDays, holdExpired, holdsSlot, slotKey, takenSlots, type SlotWindow } from "@/lib/slots";
import { applyQuoteAction } from "@/lib/status";
import { statusLine } from "@/lib/status-line";
import { addDaysToDateString, HOUR_MS, sgDateString } from "@/lib/time";
import type { Quote, QuoteStatus } from "@/lib/types";

const ROOT = join(__dirname, "..");
const migration = (f: string) => readFileSync(join(ROOT, "supabase", "migrations", f), "utf8");
// Thu 17 Dec 2026, 10am in Singapore.
const NOW = new Date("2026-12-17T02:00:00Z");
const iso = (hoursFromNow: number) => new Date(NOW.getTime() + hoursFromNow * HOUR_MS).toISOString();
const STATUSES: QuoteStatus[] = ["pending", "deposit_claimed", "slot_locked", "unpaid_balance", "completed", "cancelled"];
/** No hold_until (sent before 0007), a hold that has passed, a hold still running. */
const HOLDS = [null, "past", "future"] as const;

let n = 0;
function q(status: QuoteStatus, over: Partial<Quote> = {}): Quote {
  n += 1;
  return {
    id: `quote${String(n).padStart(8, "0")}`,
    owner_id: "o",
    customer_name: `Customer ${n}`,
    customer_phone: "6591234567",
    service_scope: "Chemical wash",
    proposed_slot: "Fri 18 Dec, 9am – 12pm",
    slot_date: "2026-12-18",
    slot_window: "am",
    customer_language: "en",
    total_cents: 24000,
    deposit_cents: 7200,
    status,
    created_at: iso(-30),
    updated_at: iso(-30),
    sent_at: iso(-30),
    deposit_claimed_at: null,
    deposit_confirmed_at: null,
    balance_claimed_at: null,
    job_done_at: null,
    fully_paid_at: null,
    warranty_expiry: null,
    invoice_number: `INV-${n}`,
    last_chased_at: null,
    chase_count: 0,
    hold_until: iso(-6),
    proof_path: null,
    proof_uploaded_at: null,
    proof_count: 0,
    prev_slot_date: null,
    prev_slot_window: null,
    prev_proposed_slot: null,
    moved_at: null,
    move_count: 0,
    warranty_days: 90,
    service_reminded_at: null,
    ...over,
  };
}

// ---------------------------------------------------------------------------------------------------
// The shared hold rule
// ---------------------------------------------------------------------------------------------------
describe("holdsSlot: who has a slot", () => {
  it("paid, locked and finished quotes always have it; cancelled never", () => {
    for (const s of ["deposit_claimed", "slot_locked", "unpaid_balance", "completed"] as const) {
      for (const h of [null, iso(-1), iso(1)]) expect(holdsSlot({ status: s, hold_until: h }, NOW)).toBe(true);
    }
    expect(holdsSlot({ status: "cancelled", hold_until: iso(1) }, NOW)).toBe(false);
  });
  it("a pending quote has it while its hold lasts; with no hold_until it keeps it", () => {
    expect(holdsSlot({ status: "pending", hold_until: iso(1) }, NOW)).toBe(true);
    expect(holdsSlot({ status: "pending", hold_until: iso(-1) }, NOW)).toBe(false);
    expect(holdsSlot({ status: "pending", hold_until: NOW.toISOString() }, NOW)).toBe(false);
    expect(holdsSlot({ status: "pending", hold_until: null }, NOW)).toBe(true);
    expect(holdsSlot({ status: "pending" }, NOW)).toBe(true);
  });
  it("holdExpired is only for pending quotes with a hold that has passed", () => {
    expect(holdExpired({ status: "pending", hold_until: iso(-1) }, NOW)).toBe(true);
    expect(holdExpired({ status: "pending", hold_until: iso(1) }, NOW)).toBe(false);
    expect(holdExpired({ status: "pending", hold_until: null }, NOW)).toBe(false);
    expect(holdExpired({ status: "deposit_claimed", hold_until: iso(-1) }, NOW)).toBe(false);
  });
});

describe("the board uses the rule", () => {
  const days = ["2026-12-18", "2026-12-19"];
  it("an expired hold shows as open; a running or missing hold shows as held", () => {
    const map = boardBookings(
      [
        q("pending", { slot_date: "2026-12-18", slot_window: "am", hold_until: iso(-1) }),
        q("pending", { slot_date: "2026-12-18", slot_window: "pm", hold_until: iso(5) }),
        q("pending", { slot_date: "2026-12-18", slot_window: "eve", hold_until: null }),
        q("deposit_claimed", { slot_date: "2026-12-19", slot_window: "am", hold_until: iso(-50) }),
      ],
      days,
      NOW,
    );
    expect(map.has("2026-12-18.am")).toBe(false);
    expect(map.get("2026-12-18.pm")?.state).toBe("held");
    expect(map.get("2026-12-18.eve")?.state).toBe("held");
    expect(map.get("2026-12-19.am")?.state).toBe("held");
  });
  it("an expired quote gives way to a newer one in the same slot", () => {
    const old = q("pending", { slot_date: "2026-12-18", slot_window: "am", hold_until: iso(-1), sent_at: iso(-30) });
    const fresh = q("pending", { slot_date: "2026-12-18", slot_window: "am", hold_until: iso(20), sent_at: iso(-4) });
    expect(boardBookings([old, fresh], days, NOW).get("2026-12-18.am")?.quote.id).toBe(fresh.id);
  });
  it("takenSlots leaves out the quote asked about", () => {
    const a = q("pending", { slot_date: "2026-12-18", slot_window: "am", hold_until: iso(2) });
    expect(takenSlots([a], NOW).has("2026-12-18.am")).toBe(true);
    expect(takenSlots([a], NOW, a.id).size).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------------
// The customer page
// ---------------------------------------------------------------------------------------------------
describe("availability on the customer page", () => {
  it("taken: the hold passed and another quote now holds the slot", () => {
    const mine = q("pending", { hold_until: iso(-2) });
    const other = q("pending", { hold_until: iso(20) });
    expect(availabilityFor(mine, [mine, other], NOW).taken).toBe(true);
  });
  it("not taken when the slot is still free, or my hold is still running", () => {
    const mine = q("pending", { hold_until: iso(-2) });
    expect(availabilityFor(mine, [mine], NOW).taken).toBe(false);
    const expiredOther = q("pending", { hold_until: iso(-1) });
    expect(availabilityFor(mine, [mine, expiredOther], NOW).taken).toBe(false);
    const running = q("pending", { hold_until: iso(3) });
    expect(availabilityFor(running, [running, q("slot_locked")], NOW).taken).toBe(false);
  });
  it("open slots: the next 10 board days, minus taken slots and the quote's own", () => {
    const days = boardDays(NOW, 10);
    const mine = q("pending", { slot_date: days[0], slot_window: "am", hold_until: iso(5) });
    const other = q("slot_locked", { slot_date: days[0], slot_window: "pm" });
    const open = availabilityFor(mine, [mine, other], NOW).openSlots.map(slotKey);
    expect(open).toHaveLength(10 * 3 - 2);
    expect(open).not.toContain(`${days[0]}.am`);
    expect(open).not.toContain(`${days[0]}.pm`);
    expect(open[0]).toBe(`${days[0]}.eve`);
    expect(open.every((k) => k.slice(0, 10) > sgDateString(NOW))).toBe(true);
  });
  it("no moves once locked, or after 3 moves", () => {
    expect(availabilityFor(q("slot_locked"), [], NOW).openSlots).toEqual([]);
    expect(availabilityFor(q("pending", { move_count: MAX_MOVES }), [], NOW).openSlots).toEqual([]);
    expect(availabilityFor(q("deposit_claimed", { move_count: 2 }), [], NOW).openSlots.length).toBeGreaterThan(0);
  });
  it("checkReslot gives the same answers as reslot_quote", () => {
    const days = boardDays(NOW, 10);
    const mine = q("pending", { slot_date: days[0], slot_window: "am", hold_until: iso(5) });
    const other = q("deposit_claimed", { slot_date: days[1], slot_window: "am" });
    const all = [mine, other];
    expect(checkReslot(mine, { date: days[2], window: "pm" }, all, NOW)).toEqual({ ok: true });
    expect(checkReslot(mine, { date: days[0], window: "am" }, all, NOW)).toEqual({ ok: false, error: "RESLOT_SAME" });
    expect(checkReslot(mine, { date: days[1], window: "am" }, all, NOW)).toEqual({ ok: false, error: "RESLOT_TAKEN" });
    expect(checkReslot(mine, { date: "2026-12-16", window: "am" }, all, NOW)).toEqual({ ok: false, error: "RESLOT_BAD_SLOT" });
    expect(checkReslot(q("pending", { move_count: 3 }), { date: days[2], window: "pm" }, all, NOW)).toEqual({ ok: false, error: "RESLOT_LIMIT" });
    expect(checkReslot(q("slot_locked"), { date: days[2], window: "pm" }, all, NOW)).toEqual({ ok: false, error: "RESLOT_NOT_ALLOWED" });
  });
  it("maps database errors to messages", () => {
    expect(reslotMessage('P0001: RESLOT_TAKEN')).toBe(RESLOT_MESSAGES.RESLOT_TAKEN);
    expect(reslotMessage("something else")).toBeNull();
  });
});

describe("payment screenshots", () => {
  it("can be sent after 'I've paid', at most 3", () => {
    expect(canSendProof(q("deposit_claimed"))).toBe(true);
    expect(canSendProof(q("deposit_claimed", { proof_count: 3 }))).toBe(false);
    expect(canSendProof(q("pending"))).toBe(false);
    expect(canSendProof(q("unpaid_balance"))).toBe(false);
    expect(canSendProof(q("unpaid_balance", { balance_claimed_at: iso(-1) }))).toBe(true);
  });
  it("recognises JPEG, PNG and WebP by their bytes only", async () => {
    const img = sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } });
    expect(sniffImageType(new Uint8Array(await img.clone().jpeg().toBuffer()))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array(await img.clone().png().toBuffer()))).toBe("image/png");
    expect(sniffImageType(new Uint8Array(await img.clone().webp().toBuffer()))).toBe("image/webp");
    expect(sniffImageType(new Uint8Array(await img.clone().gif().toBuffer()))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
  });
  it("re-encoding removes EXIF and location data, and shrinks big pictures", async () => {
    const withExif = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#3a8" } })
      .jpeg()
      .withExif({ IFD0: { Make: "PhoneCo", Model: "Secret 1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "1/1 17/1 0/1" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const out = await reencodeProof(new Uint8Array(withExif));
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(2000);
    expect(out.includes(Buffer.from("PhoneCo"))).toBe(false);
  });
  it("rejects bytes that are not a picture", async () => {
    await expect(reencodeProof(new TextEncoder().encode("not an image"))).rejects.toThrow();
  });
});

describe("the contractor's view", () => {
  it("a recent move shows in Needs you with the old slot", () => {
    const moved = q("pending", {
      slot_date: "2026-12-19",
      slot_window: "am",
      prev_slot_date: "2026-12-18",
      prev_slot_window: "eve",
      moved_at: iso(-1),
      move_count: 1,
      hold_until: iso(23),
      sent_at: iso(-3),
    });
    expect(recentlyMoved(moved, NOW)).toBe(true);
    expect(quoteGroup(moved, NOW)).toBe("action");
    expect(statusLine(moved, NOW).text).toBe("Moved to Sat 19 Dec, 9am – 12pm (was Fri 18 Dec, 3pm – 6pm)");
    expect(recentlyMoved({ ...moved, moved_at: iso(-25) }, NOW)).toBe(false);
    expect(quoteGroup({ ...moved, moved_at: iso(-25) }, NOW)).toBe("waiting");
  });
  it("an expired hold says the slot is open again; the quote stays in the list", () => {
    const line = statusLine(q("pending", { hold_until: iso(-6), sent_at: iso(-30) }), NOW);
    expect(line.text).toBe("No reply for 1 day, slot open again");
    expect(quoteGroup(q("pending", { hold_until: iso(-6) }), NOW)).toBe("action");
  });
  it("says when a screenshot came with the payment claim", () => {
    expect(statusLine(q("deposit_claimed", { proof_uploaded_at: iso(-1) }), NOW).text).toBe("Says they paid the S$72 deposit and sent a screenshot");
  });
  it("'Not received' gives the customer a fresh 24 hours", () => {
    const r = applyQuoteAction(q("deposit_claimed"), "owner_reject_deposit", { actor: "owner", now: NOW });
    expect(r.ok && r.patch.hold_until).toBe(new Date(NOW.getTime() + HOLD_MS).toISOString());
  });
});

// ---------------------------------------------------------------------------------------------------
// The demo behaves the same
// ---------------------------------------------------------------------------------------------------
describe("demo store", () => {
  function store() {
    const mem = new Map<string, string>();
    const kv: KeyValueStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
    const s = createDemoStore(kv);
    s.open(DEFAULT_DEMO_PARAMS, NOW);
    return { s, mem };
  }

  it("seeds holds 24 hours after sending, and Ms Wong's move", () => {
    const { s } = store();
    const quotes = s.read()!.quotes;
    for (const x of quotes) {
      // 24 hours from sending, or from the move for a moved quote.
      const from = new Date(x.moved_at ?? x.sent_at).getTime();
      expect(new Date(x.hold_until!).getTime() - from).toBe(HOLD_MS);
    }
    const wong = quotes.find((x) => x.customer_name === "Ms Wong")!;
    expect(recentlyMoved(wong, NOW)).toBe(true);
  });

  it("moves a quote to an open slot, keeps the old one and resets the hold", () => {
    const { s } = store();
    const tan = s.read()!.quotes.find((x) => x.customer_name === "Mrs Tan")!;
    const target = s.view(tan.id, NOW)!.availability.openSlots[0];
    const r = s.customerReslot(tan.id, slotKey(target), NOW);
    expect(r.ok).toBe(true);
    const after = s.read()!.quotes.find((x) => x.id === tan.id)!;
    expect(slotKey({ date: after.slot_date!, window: after.slot_window! })).toBe(slotKey(target));
    expect(after.prev_slot_date).toBe(tan.slot_date);
    expect(after.move_count).toBe(1);
    expect(after.hold_until).toBe(new Date(NOW.getTime() + HOLD_MS).toISOString());
  });

  it("refuses a taken slot, both for the customer and in New quote", () => {
    const { s } = store();
    const quotes = s.read()!.quotes;
    const tan = quotes.find((x) => x.customer_name === "Mrs Tan")!;
    const siti = quotes.find((x) => x.customer_name === "Mdm Siti")!;
    expect(s.customerReslot(tan.id, slotKey({ date: siti.slot_date!, window: siti.slot_window! }), NOW)).toEqual({
      ok: false,
      error: RESLOT_MESSAGES.RESLOT_TAKEN,
    });
    const created = s.createQuote(
      {
        customer_name: "Mr Ong",
        customer_phone: "91234567",
        service_scope: "Wash",
        proposed_slot: "x",
        slot_date: siti.slot_date!,
        slot_window: siti.slot_window!,
        total: "100",
        deposit: "30",
      } as never,
      NOW,
    );
    expect(created.ok).toBe(false);
  });

  it("a slot given away blocks paying until the customer picks another time", () => {
    const { s } = store();
    // Mrs Tan's hold (sent 50 hours ago) has run out. Book her slot for someone else.
    const tan = s.read()!.quotes.find((x) => x.customer_name === "Mrs Tan")!;
    expect(s.view(tan.id, NOW)!.availability.taken).toBe(false);
    const created = s.createQuote(
      {
        customer_name: "Mr Ong",
        customer_phone: "91234567",
        service_scope: "Wash",
        proposed_slot: "x",
        slot_date: tan.slot_date!,
        slot_window: tan.slot_window!,
        total: "100",
        deposit: "30",
      } as never,
      NOW,
    );
    expect(created.ok).toBe(true);
    expect(s.view(tan.id, NOW)!.availability.taken).toBe(true);
    expect(s.customerAction(tan.id, "customer_claim_deposit", NOW)).toEqual({ ok: false, error: "This time was given to someone else. Pick another time." });
    const next = s.view(tan.id, NOW)!.availability.openSlots[0];
    expect(s.customerReslot(tan.id, slotKey(next), NOW).ok).toBe(true);
    expect(s.customerAction(tan.id, "customer_claim_deposit", NOW).ok).toBe(true);
  });

  it("counts screenshots, at most 3", () => {
    const { s } = store();
    const rajan = s.read()!.quotes.find((x) => x.customer_name === "Mr Rajan")!;
    expect(rajan.proof_count).toBe(1);
    expect(s.customerProof(rajan.id, NOW).ok).toBe(true);
    expect(s.customerProof(rajan.id, NOW).ok).toBe(true);
    expect(s.customerProof(rajan.id, NOW).ok).toBe(false);
  });

  it("older saved demos without the Step D fields still load", () => {
    const { s, mem } = store();
    const state = freshDemoState(DEFAULT_DEMO_PARAMS, NOW);
    const old = {
      ...state,
      quotes: state.quotes.map((x) => {
        const rest: Partial<Quote> = { ...x };
        delete rest.hold_until;
        delete rest.move_count;
        delete rest.proof_count;
        return rest;
      }),
    };
    mem.set(DEMO_STORAGE_KEY, JSON.stringify(old));
    const quotes = s.read()!.quotes;
    expect(quotes.every((x) => x.hold_until === null && x.move_count === 0 && x.proof_count === 0)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------
// Migration 0007 (PGlite), and the app's rule against the database's
// ---------------------------------------------------------------------------------------------------
describe("migration 0007 (PGlite)", () => {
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
  const ME = "77777777-7777-7777-7777-777777777777";
  const FILES = ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql", "0004_quote_defaults.sql", "0005_structured_slot.sql", "0006_languages.sql"];
  let db: PGlite;
  let seq = 0;
  let today: string;

  const asMe = () => db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ME}', false); set role authenticated;`);
  const asServer = () => db.exec("reset role;");
  /** A quote of mine in a slot, inserted as the app does (signed in). Returns its id. */
  async function insert(date: string, w: SlotWindow): Promise<string> {
    seq += 1;
    const id = `D7quote${String(seq).padStart(10, "0")}`;
    await asMe();
    await db.query(
      `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents, slot_date, slot_window)
       values ($1, 'Mrs Tan', '6591234567', 'Wash', 'x', 24000, 7200, $2, $3)`,
      [id, date, w],
    );
    await asServer();
    return id;
  }
  async function reslot(id: string, date: string, w: string): Promise<string> {
    try {
      await db.query(`select id from public.reslot_quote($1, $2::date, $3, 'New slot')`, [id, date, w]);
      return "ok";
    } catch (e) {
      return /RESLOT_[A-Z_]+/.exec((e as Error).message)?.[0] ?? (e as Error).message;
    }
  }

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of FILES) await db.exec(migration(f));
    await db.exec(`insert into auth.users (id, email) values ('${ME}', 'me@example.com');`);
    // A paying contractor, so the free plan's 10-job limit does not stop the test quotes.
    await db.exec(`update public.profiles set subscription_status = 'active' where id = '${ME}';`);
    await db.exec(migration("0007_proof_hold_reslot.sql"));
    await db.exec(migration("0007_proof_hold_reslot.sql")); // safe to re-run
    today = (await db.query<{ d: string }>(`select ((now() at time zone 'Asia/Singapore')::date)::text as d`)).rows[0].d;
  });
  afterAll(async () => {
    await db.close();
  });

  it("creates the private bucket: 5 MB, jpg/png/webp only", async () => {
    expect((await db.query(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'payment-proofs'`)).rows[0]).toEqual({
      public: false,
      file_size_limit: 5242880,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp"],
    });
  });

  it("sets hold_until to 24 hours after sending, whatever the app sends", async () => {
    const id = await insert(addDaysToDateString(today, 3), "am");
    const r = (await db.query<{ ok: boolean }>(`select abs(extract(epoch from hold_until - sent_at) - 86400) < 5 as ok from public.quotes where id = $1`, [id])).rows[0];
    expect(r.ok).toBe(true);
    await asMe();
    await expect(
      db.exec(
        `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents, hold_until)
         values ('D7holdForgedAAAAA', 'X', '6591234567', 'W', 'x', 100, 0, now() + interval '30 days')`,
      ),
    ).rejects.toThrow(/permission denied/);
    await asServer();
  });

  it("the contractor may reset hold_until on their own quote ('Not received')", async () => {
    const id = await insert(addDaysToDateString(today, 3), "pm");
    await asMe();
    await db.query(`update public.quotes set hold_until = now() + interval '24 hours' where id = $1`, [id]);
    await expect(db.query(`update public.quotes set move_count = 0 where id = $1`, [id])).rejects.toThrow(/permission denied/);
    await asServer();
  });

  it("caps screenshots and moves at 3", async () => {
    const id = await insert(addDaysToDateString(today, 4), "am");
    await expect(db.query(`update public.quotes set proof_count = 4 where id = $1`, [id])).rejects.toThrow(/quotes_proof_count_valid/);
    await expect(db.query(`update public.quotes set move_count = 4 where id = $1`, [id])).rejects.toThrow(/quotes_move_count_valid/);
    await expect(db.query(`update public.quotes set proof_path = '../etc/passwd' where id = $1`, [id])).rejects.toThrow(/quotes_proof_path_valid/);
  });

  it("reslot_quote is for the server only", async () => {
    const id = await insert(addDaysToDateString(today, 5), "am");
    for (const role of ["authenticated", "anon"]) {
      await db.exec(`set role ${role};`);
      await expect(db.query(`select public.reslot_quote($1, $2::date, 'pm', 'x')`, [id, addDaysToDateString(today, 5)])).rejects.toThrow(/permission denied/);
      await asServer();
    }
  });

  it("moves a quote: keeps the old slot, counts the move, resets the hold", async () => {
    const date = addDaysToDateString(today, 6);
    const id = await insert(date, "am");
    await db.query(`update public.quotes set hold_until = now() - interval '1 hour' where id = $1`, [id]);
    expect(await reslot(id, date, "eve")).toBe("ok");
    const r = (
      await db.query<Record<string, unknown>>(
        `select slot_window, prev_slot_date::text as prev_date, prev_slot_window, prev_proposed_slot, proposed_slot, move_count,
                abs(extract(epoch from hold_until - now()) - 86400) < 5 as fresh_hold, moved_at is not null as moved
           from public.quotes where id = $1`,
        [id],
      )
    ).rows[0];
    expect(r).toEqual({ slot_window: "eve", prev_date: date, prev_slot_window: "am", prev_proposed_slot: "x", proposed_slot: "New slot", move_count: 1, fresh_hold: true, moved: true });
  });

  it("refuses past, far, same, invalid slots, finished quotes and a 4th move", async () => {
    const date = addDaysToDateString(today, 7);
    const id = await insert(date, "am");
    expect(await reslot(id, date, "am")).toBe("RESLOT_SAME");
    expect(await reslot(id, addDaysToDateString(today, -1), "am")).toBe("RESLOT_PAST");
    expect(await reslot(id, addDaysToDateString(today, 61), "am")).toBe("RESLOT_BAD_SLOT");
    expect(await reslot(id, date, "night")).toBe("RESLOT_BAD_SLOT");
    expect(await reslot("D7nothereAAAAAAAA", date, "pm")).toBe("RESLOT_NOT_FOUND");
    expect(await reslot(id, date, "pm")).toBe("ok");
    expect(await reslot(id, date, "eve")).toBe("ok");
    expect(await reslot(id, addDaysToDateString(today, 8), "am")).toBe("ok");
    expect(await reslot(id, addDaysToDateString(today, 8), "pm")).toBe("RESLOT_LIMIT");
    const locked = await insert(addDaysToDateString(today, 9), "am");
    await db.query(`update public.quotes set status = 'slot_locked' where id = $1`, [locked]);
    expect(await reslot(locked, addDaysToDateString(today, 9), "pm")).toBe("RESLOT_NOT_ALLOWED");
  });

  it("the app's holdsSlot and the database agree on every status and hold", async () => {
    // One row per case: another quote sits in the target slot; can a customer move into it?
    let day = 12;
    for (const status of STATUSES) {
      for (const hold of HOLDS) {
        day += 1;
        const date = addDaysToDateString(today, day);
        const mover = await insert(date, "am");
        const other = await insert(date, "pm");
        const holdSql = hold === null ? "null" : hold === "past" ? "now() - interval '1 hour'" : "now() + interval '1 hour'";
        await db.query(`update public.quotes set status = $2, hold_until = ${holdSql} where id = $1`, [other, status]);
        const row = (await db.query<{ status: QuoteStatus; hold_until: string | null }>(`select status, hold_until::text from public.quotes where id = $1`, [other])).rows[0];
        const appSaysTaken = holdsSlot({ status: row.status, hold_until: row.hold_until && new Date(row.hold_until).toISOString() }, new Date());
        const dbAnswer = await reslot(mover, date, "pm");
        expect({ status, hold, taken: dbAnswer === "RESLOT_TAKEN" }).toEqual({ status, hold, taken: appSaysTaken });
        if (!appSaysTaken) expect(dbAnswer).toBe("ok");
      }
    }
  });
});
