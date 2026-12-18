/**
 * The no-signup demo sandbox (/try) runs entirely in the browser on localStorage. Nothing here
 * talks to the server or the database. It reuses the real status machine and validation, so the
 * demo behaves exactly like the product.
 */

import { availabilityFor, canSendProof, checkReslot, HOLD_MS, MAX_PROOFS, publicQuote, RESLOT_MESSAGES, SLOT_GIVEN_AWAY } from "./customer-slot";
import type { CustomerActionResult } from "./customer-types";
import type { CreateQuoteResult, OwnerActionResult, QuoteFormInput, SavePresetsResult } from "./dashboard-types";
import { checkPresetList, type ServicePreset } from "./presets";
import { generatePublicId } from "./ids";
import type { DemoParams } from "./prospects";
import { applyQuoteAction, type CustomerAction, type OwnerAction, type QuotePatch } from "./status";
import { normalizeQuote } from "./quote-fields";
import { boardDays, parseSlotKey, slotKey, slotLabel, takenSlots, type Slot } from "./slots";
import { addDaysToDateString, HOUR_MS, sgDateString } from "./time";
import type { PublicMerchant, PublicQuoteView, Quote } from "./types";
import { validateNewQuote } from "./validation";

// v3: the seed has past customers for Repeat business, so older saved demos are reseeded.
export const DEMO_STORAGE_KEY = "ql:demo:v3";
export const DEMO_WARRANTY_DAYS = 90;
export const DEMO_MAX_QUOTES = 50;


export interface DemoState {
  version: 2;
  /** Which demo link created this state; a different link starts a fresh demo. */
  signature: string;
  params: DemoParams;
  quotes: Quote[];
  nextInvoiceNo: number;
  /** The price list, once edited from New quote. Missing means the default list. */
  presets?: ServicePreset[];
}

/** The subset of the Storage API we use, so tests can pass an in-memory stand-in. */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function demoSignature(p: DemoParams): string {
  return JSON.stringify([p.company, p.uen, p.phone, p.reviewUrl, p.prospectId]);
}

export function demoMerchant(p: DemoParams): PublicMerchant {
  return {
    company_name: p.company,
    uen: p.uen,
    // Never claim verification in the demo: the badge is only for UENs checked against ACRA.
    uen_verified: false,
    uen_verified_name: null,
    paynow_proxy_type: "uen",
    paynow_proxy_value: p.uen,
    business_whatsapp: p.phone,
    google_review_url: p.reviewUrl,
    gst_registered: false,
    gst_reg_no: null,
    warranty_days: DEMO_WARRANTY_DAYS,
  };
}

function invoiceNo(n: number): string {
  return `INV-${String(n).padStart(5, "0")}`;
}

/**
 * Realistic fake jobs, one in every pipeline stage. Every customer phone is the demo company's own
 * number, so tapping a WhatsApp button in the demo opens a chat with yourself, never a stranger.
 */
export function seedQuotes(p: DemoParams, now: Date): Quote[] {
  const t = now.getTime();
  const iso = (hoursAgo: number) => new Date(t - hoursAgo * HOUR_MS).toISOString();
  const days = boardDays(now);
  const yesterday = addDaysToDateString(sgDateString(now), -1);
  const lastWeek = addDaysToDateString(sgDateString(now), -6);
  const slot = (s: Slot) => ({ proposed_slot: slotLabel(s), slot_date: s.date, slot_window: s.window });
  const base = (
    n: number,
    hoursAgo: number,
  ): Omit<Quote, "customer_name" | "service_scope" | "proposed_slot" | "slot_date" | "slot_window" | "total_cents" | "deposit_cents" | "status"> => ({
    id: generatePublicId(),
    owner_id: "demo",
    customer_phone: p.phone,
    customer_language: "en",
    created_at: iso(hoursAgo),
    updated_at: iso(hoursAgo),
    sent_at: iso(hoursAgo),
    deposit_claimed_at: null,
    deposit_confirmed_at: null,
    balance_claimed_at: null,
    job_done_at: null,
    fully_paid_at: null,
    warranty_expiry: null,
    invoice_number: invoiceNo(n),
    last_chased_at: null,
    chase_count: 0,
    hold_until: new Date(t - hoursAgo * HOUR_MS + HOLD_MS).toISOString(),
    proof_path: null,
    proof_uploaded_at: null,
    proof_count: 0,
    prev_slot_date: null,
    prev_slot_window: null,
    prev_proposed_slot: null,
    moved_at: null,
    move_count: 0,
    warranty_days: DEMO_WARRANTY_DAYS,
    service_reminded_at: null,
  });
  /** A job finished `daysAgo` days ago and paid in full, for Repeat business. */
  const pastJob = (n: number, daysAgo: number) => {
    const done = iso(daysAgo * 24);
    return {
      ...base(n, daysAgo * 24 + 72),
      ...slot({ date: addDaysToDateString(sgDateString(now), -daysAgo), window: "am" as const }),
      status: "completed" as const,
      deposit_claimed_at: iso(daysAgo * 24 + 50),
      deposit_confirmed_at: iso(daysAgo * 24 + 48),
      job_done_at: done,
      fully_paid_at: done,
      warranty_expiry: addDaysToDateString(sgDateString(new Date(done)), DEMO_WARRANTY_DAYS),
    };
  };

  const completedDone = iso(5 * 24);
  return [
    {
      ...base(10, 2),
      customer_name: "Ms Wong",
      service_scope: "2 × Gas top-up",
      ...slot({ date: days[0], window: "pm" }),
      total_cents: 12000,
      deposit_cents: 3600,
      status: "pending",
      // Moved from the customer page an hour ago: shows in Needs you, with a fresh 24-hour hold.
      prev_slot_date: days[1],
      prev_slot_window: "eve",
      prev_proposed_slot: slotLabel({ date: days[1], window: "eve" }),
      moved_at: iso(1),
      move_count: 1,
      hold_until: new Date(t - HOUR_MS + HOLD_MS).toISOString(),
    },
    {
      ...base(9, 3),
      customer_name: "Mr Rajan",
      service_scope: "Gas top-up",
      ...slot({ date: days[2], window: "pm" }),
      total_cents: 6000,
      deposit_cents: 1800,
      status: "deposit_claimed",
      deposit_claimed_at: iso(1),
      proof_uploaded_at: iso(1),
      proof_count: 1,
    },
    {
      ...base(8, 26),
      customer_name: "Mr Lim",
      service_scope: "3 × General service",
      ...slot({ date: days[3], window: "am" }),
      total_cents: 9000,
      deposit_cents: 2700,
      status: "pending",
    },
    {
      ...base(7, 50),
      customer_name: "Mrs Tan",
      service_scope: "3 × Chemical wash",
      ...slot({ date: days[1], window: "am" }),
      total_cents: 24000,
      deposit_cents: 7200,
      status: "pending",
    },
    {
      ...base(6, 30),
      customer_name: "Mdm Siti",
      service_scope: "2 × Chemical wash",
      ...slot({ date: days[0], window: "am" }),
      total_cents: 16000,
      deposit_cents: 4800,
      status: "slot_locked",
      deposit_claimed_at: iso(28),
      deposit_confirmed_at: iso(27),
    },
    {
      ...base(5, 4 * 24),
      customer_name: "Mr Chua",
      service_scope: "Installation",
      ...slot({ date: yesterday, window: "am" }),
      total_cents: 128000,
      deposit_cents: 30000,
      status: "unpaid_balance",
      deposit_claimed_at: iso(3 * 24 + 20),
      deposit_confirmed_at: iso(3 * 24 + 18),
      job_done_at: iso(24),
    },
    {
      ...base(4, 8 * 24),
      customer_name: "Mrs Lee",
      service_scope: "2 × General service",
      ...slot({ date: lastWeek, window: "eve" }),
      total_cents: 6000,
      deposit_cents: 0,
      status: "completed",
      deposit_confirmed_at: iso(7 * 24),
      job_done_at: completedDone,
      fully_paid_at: completedDone,
      warranty_expiry: addDaysToDateString(sgDateString(new Date(completedDone)), DEMO_WARRANTY_DAYS),
    },
    // Repeat business: two customers last served more than 90 days ago (Home: "due for a service"),
    // and Mrs Tan, whose earlier job makes her new quote a returning customer's.
    { ...pastJob(3, 120), customer_name: "Mr Goh", service_scope: "Chemical wash", total_cents: 8000, deposit_cents: 2400 },
    {
      ...pastJob(2, 160),
      customer_name: "Mrs Tan",
      service_scope: "3 × General service",
      total_cents: 9000,
      deposit_cents: 2700,
    },
    {
      ...pastJob(1, 200),
      customer_name: "Mdm Ho",
      customer_language: "zh",
      service_scope: "化学清洗 × 2",
      total_cents: 16000,
      deposit_cents: 4800,
    },
  ];
}

export function freshDemoState(p: DemoParams, now: Date): DemoState {
  return { version: 2, signature: demoSignature(p), params: p, quotes: seedQuotes(p, now), nextInvoiceNo: 11 };
}

function isDemoState(v: unknown): v is DemoState {
  const s = v as DemoState | null;
  return Boolean(s && s.version === 2 && typeof s.signature === "string" && s.params && Array.isArray(s.quotes) && typeof s.nextInvoiceNo === "number");
}

/** localStorage when available; otherwise (private mode, storage disabled) an in-memory map. */
export function browserStorage(): KeyValueStorage {
  try {
    const ls = window.localStorage;
    const probe = "ql:probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return ls;
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    };
  }
}

export interface DemoStore {
  /** Current state, or null if no demo has been started on this device. */
  read(): DemoState | null;
  /** State for these demo parameters: the saved one if it matches, otherwise freshly seeded. */
  open(p: DemoParams, now?: Date): DemoState;
  reset(p: DemoParams, now?: Date): DemoState;
  view(id: string, now?: Date): PublicQuoteView | null;
  createQuote(input: QuoteFormInput, now?: Date): CreateQuoteResult;
  ownerAction(id: string, action: OwnerAction, now?: Date): OwnerActionResult;
  customerAction(id: string, action: CustomerAction, now?: Date): CustomerActionResult;
  customerReslot(id: string, slotKey: string, now?: Date): CustomerActionResult;
  customerProof(id: string, now?: Date): CustomerActionResult;
  recordChase(id: string, now?: Date): void;
  savePresets(presets: ServicePreset[]): SavePresetsResult;
  markReminded(id: string, now?: Date): OwnerActionResult;
}

export function toPublicView(q: Quote, p: DemoParams, all: Quote[] = [], now = new Date()): PublicQuoteView {
  const quote = publicQuote(normalizeQuote(q));
  const movable = q.status === "pending" || q.status === "deposit_claimed";
  return {
    quote,
    // Each quote keeps the warranty it was sent with.
    merchant: { ...demoMerchant(p), warranty_days: normalizeQuote(q).warranty_days },
    availability: movable ? availabilityFor(quote, all.map(normalizeQuote), now) : { taken: false, openSlots: [] },
  };
}

export function createDemoStore(storage: KeyValueStorage): DemoStore {
  function read(): DemoState | null {
    try {
      const raw = storage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      // Demo quotes saved before Step D lack the hold, move and screenshot fields.
      return isDemoState(parsed) ? { ...parsed, quotes: parsed.quotes.map(normalizeQuote) } : null;
    } catch {
      return null;
    }
  }

  function write(s: DemoState): DemoState {
    try {
      storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Storage full or blocked: the demo keeps working for this page view.
    }
    return s;
  }

  function patchQuote(id: string, patch: QuotePatch | Partial<Quote>, now: Date): Quote | null {
    const s = read();
    if (!s) return null;
    const i = s.quotes.findIndex((q) => q.id === id);
    if (i === -1) return null;
    const updated: Quote = { ...s.quotes[i], ...patch, updated_at: now.toISOString() };
    s.quotes[i] = updated;
    write(s);
    return updated;
  }

  function viewAfter(id: string, patch: QuotePatch | Partial<Quote>, now: Date): CustomerActionResult {
    const updated = patchQuote(id, patch, now);
    const state = read();
    return updated && state ? { ok: true, view: toPublicView(updated, state.params, state.quotes, now) } : { ok: false, error: "Quote not found." };
  }

  function find(id: string): { state: DemoState; quote: Quote } | null {
    const state = read();
    const quote = state?.quotes.find((q) => q.id === id);
    return state && quote ? { state, quote } : null;
  }

  return {
    read,

    open(p, now = new Date()) {
      const s = read();
      if (s && s.signature === demoSignature(p)) return s;
      return write(freshDemoState(p, now));
    },

    reset(p, now = new Date()) {
      return write(freshDemoState(p, now));
    },

    view(id, now = new Date()) {
      const f = find(id);
      return f ? toPublicView(f.quote, f.state.params, f.state.quotes, now) : null;
    },

    createQuote(input, now = new Date()) {
      const s = read();
      if (!s) return { ok: false, message: "The demo was reset. Reload the page to start again." };
      const v = validateNewQuote(input as unknown as Record<string, unknown>);
      if (!v.ok) return { ok: false, errors: v.errors };
      const { slot_date, slot_window } = v.value;
      if (slot_date && slot_window && takenSlots(s.quotes, now).has(slotKey({ date: slot_date, window: slot_window }))) {
        return { ok: false, errors: { proposed_slot: "That slot is already held or booked. Pick an open one." } };
      }
      const at = now.toISOString();
      const quote: Quote = {
        ...v.value,
        customer_language: v.value.customer_language ?? "en",
        id: generatePublicId(),
        owner_id: "demo",
        status: "pending",
        created_at: at,
        updated_at: at,
        sent_at: at,
        deposit_claimed_at: null,
        deposit_confirmed_at: null,
        balance_claimed_at: null,
        job_done_at: null,
        fully_paid_at: null,
        warranty_expiry: null,
        invoice_number: invoiceNo(s.nextInvoiceNo),
        last_chased_at: null,
        chase_count: 0,
        hold_until: new Date(now.getTime() + HOLD_MS).toISOString(),
        proof_path: null,
        proof_uploaded_at: null,
        proof_count: 0,
        prev_slot_date: null,
        prev_slot_window: null,
        prev_proposed_slot: null,
        moved_at: null,
        move_count: 0,
        warranty_days: DEMO_WARRANTY_DAYS,
        service_reminded_at: null,
      };
      s.nextInvoiceNo += 1;
      s.quotes = [quote, ...s.quotes].slice(0, DEMO_MAX_QUOTES);
      write(s);
      return { ok: true, quote };
    },

    ownerAction(id, action, now = new Date()) {
      const f = find(id);
      if (!f) return { ok: false, error: "Job not found." };
      const r = applyQuoteAction(f.quote, action, { actor: "owner", now, warrantyDays: f.quote.warranty_days });
      if (!r.ok) return r;
      const updated = patchQuote(id, r.patch, now);
      return updated ? { ok: true, quote: updated } : { ok: false, error: "Job not found." };
    },

    customerAction(id, action, now = new Date()) {
      const f = find(id);
      if (!f) return { ok: false, error: "Quote not found." };
      if (f.quote.status === "pending" && toPublicView(f.quote, f.state.params, f.state.quotes, now).availability.taken) {
        return { ok: false, error: SLOT_GIVEN_AWAY };
      }
      const r = applyQuoteAction(f.quote, action, { actor: "customer", now });
      if (!r.ok) return r;
      return viewAfter(id, r.patch, now);
    },

    customerReslot(id, key, now = new Date()) {
      const f = find(id);
      const slot = parseSlotKey(key);
      if (!f) return { ok: false, error: RESLOT_MESSAGES.RESLOT_NOT_FOUND };
      if (!slot) return { ok: false, error: RESLOT_MESSAGES.RESLOT_BAD_SLOT };
      const check = checkReslot(f.quote, slot, f.state.quotes, now);
      if (!check.ok) return { ok: false, error: RESLOT_MESSAGES[check.error] };
      return viewAfter(
        id,
        {
          prev_slot_date: f.quote.slot_date,
          prev_slot_window: f.quote.slot_window,
          prev_proposed_slot: f.quote.proposed_slot,
          slot_date: slot.date,
          slot_window: slot.window,
          proposed_slot: slotLabel(slot),
          moved_at: now.toISOString(),
          move_count: f.quote.move_count + 1,
          hold_until: new Date(now.getTime() + HOLD_MS).toISOString(),
        },
        now,
      );
    },

    customerProof(id, now = new Date()) {
      const f = find(id);
      if (!f) return { ok: false, error: "Quote not found." };
      if (f.quote.proof_count >= MAX_PROOFS) return { ok: false, error: `You have sent ${MAX_PROOFS} screenshots already. Please message the contractor on WhatsApp.` };
      if (!canSendProof(f.quote)) return { ok: false, error: "You can send a screenshot after tapping \u201cI've paid\u201d." };
      // The demo keeps no file: only the fact that a screenshot was sent.
      return viewAfter(id, { proof_uploaded_at: now.toISOString(), proof_count: f.quote.proof_count + 1 }, now);
    },

    recordChase(id, now = new Date()) {
      const f = find(id);
      if (!f) return;
      patchQuote(id, { chase_count: f.quote.chase_count + 1, last_chased_at: now.toISOString() }, now);
    },

    savePresets(presets) {
      const s = read();
      if (!s) return { ok: false, message: "The demo was reset. Reload the page to start again." };
      const checked = checkPresetList(presets);
      if (!checked.ok) return { ok: false, message: checked.message };
      write({ ...s, presets: checked.value });
      return { ok: true, presets: checked.value };
    },

    markReminded(id, now = new Date()) {
      const f = find(id);
      if (!f || f.quote.status !== "completed") return { ok: false, error: "Job not found." };
      const updated = patchQuote(id, { service_reminded_at: now.toISOString() }, now);
      return updated ? { ok: true, quote: updated } : { ok: false, error: "Job not found." };
    },
  };
}
