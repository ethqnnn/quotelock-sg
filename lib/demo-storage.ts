/**
 * The no-signup demo sandbox (/try) runs entirely in the browser on localStorage. Nothing here
 * talks to the server or the database. It reuses the real status machine and validation, so the
 * demo behaves exactly like the product.
 */

import type { CustomerActionResult } from "./customer-types";
import type { CreateQuoteResult, OwnerActionResult, QuoteFormInput } from "./dashboard-types";
import { generatePublicId } from "./ids";
import type { DemoParams } from "./prospects";
import { applyQuoteAction, type CustomerAction, type OwnerAction, type QuotePatch } from "./status";
import { boardDays, slotLabel, type Slot } from "./slots";
import { addDaysToDateString, HOUR_MS, sgDateString } from "./time";
import type { PublicMerchant, PublicQuoteView, Quote } from "./types";
import { validateNewQuote } from "./validation";

// v2: quotes carry a structured slot (migration 0005), so older saved demos are reseeded.
export const DEMO_STORAGE_KEY = "ql:demo:v2";
export const DEMO_WARRANTY_DAYS = 90;
export const DEMO_MAX_QUOTES = 50;


export interface DemoState {
  version: 2;
  /** Which demo link created this state; a different link starts a fresh demo. */
  signature: string;
  params: DemoParams;
  quotes: Quote[];
  nextInvoiceNo: number;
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
  });

  const completedDone = iso(5 * 24);
  return [
    {
      ...base(7, 2),
      customer_name: "Ms Wong",
      service_scope: "2 × Gas top-up",
      ...slot({ date: days[0], window: "pm" }),
      total_cents: 12000,
      deposit_cents: 3600,
      status: "pending",
    },
    {
      ...base(6, 3),
      customer_name: "Mr Rajan",
      service_scope: "Gas top-up",
      ...slot({ date: days[2], window: "pm" }),
      total_cents: 6000,
      deposit_cents: 1800,
      status: "deposit_claimed",
      deposit_claimed_at: iso(1),
    },
    {
      ...base(5, 26),
      customer_name: "Mr Lim",
      service_scope: "3 × General service",
      ...slot({ date: days[3], window: "am" }),
      total_cents: 9000,
      deposit_cents: 2700,
      status: "pending",
    },
    {
      ...base(4, 50),
      customer_name: "Mrs Tan",
      service_scope: "3 × Chemical wash",
      ...slot({ date: days[1], window: "am" }),
      total_cents: 24000,
      deposit_cents: 7200,
      status: "pending",
    },
    {
      ...base(3, 30),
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
      ...base(2, 4 * 24),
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
      ...base(1, 8 * 24),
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
  ];
}

export function freshDemoState(p: DemoParams, now: Date): DemoState {
  return { version: 2, signature: demoSignature(p), params: p, quotes: seedQuotes(p, now), nextInvoiceNo: 8 };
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
  view(id: string): PublicQuoteView | null;
  createQuote(input: QuoteFormInput, now?: Date): CreateQuoteResult;
  ownerAction(id: string, action: OwnerAction, now?: Date): OwnerActionResult;
  customerAction(id: string, action: CustomerAction, now?: Date): CustomerActionResult;
  recordChase(id: string, now?: Date): void;
}

export function toPublicView(q: Quote, p: DemoParams): PublicQuoteView {
  return {
    quote: {
      id: q.id,
      customer_name: q.customer_name,
      customer_phone: q.customer_phone,
      service_scope: q.service_scope,
      proposed_slot: q.proposed_slot,
      slot_date: q.slot_date ?? null,
      slot_window: q.slot_window ?? null,
      customer_language: q.customer_language ?? "en",
      total_cents: q.total_cents,
      deposit_cents: q.deposit_cents,
      status: q.status,
      created_at: q.created_at,
      sent_at: q.sent_at,
      deposit_claimed_at: q.deposit_claimed_at,
      deposit_confirmed_at: q.deposit_confirmed_at,
      balance_claimed_at: q.balance_claimed_at,
      job_done_at: q.job_done_at,
      fully_paid_at: q.fully_paid_at,
      warranty_expiry: q.warranty_expiry,
      invoice_number: q.invoice_number,
    },
    merchant: demoMerchant(p),
  };
}

export function createDemoStore(storage: KeyValueStorage): DemoStore {
  function read(): DemoState | null {
    try {
      const raw = storage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isDemoState(parsed) ? parsed : null;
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

    view(id) {
      const f = find(id);
      return f ? toPublicView(f.quote, f.state.params) : null;
    },

    createQuote(input, now = new Date()) {
      const s = read();
      if (!s) return { ok: false, message: "The demo was reset. Reload the page to start again." };
      const v = validateNewQuote(input as unknown as Record<string, unknown>);
      if (!v.ok) return { ok: false, errors: v.errors };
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
      };
      s.nextInvoiceNo += 1;
      s.quotes = [quote, ...s.quotes].slice(0, DEMO_MAX_QUOTES);
      write(s);
      return { ok: true, quote };
    },

    ownerAction(id, action, now = new Date()) {
      const f = find(id);
      if (!f) return { ok: false, error: "Job not found." };
      const r = applyQuoteAction(f.quote, action, { actor: "owner", now, warrantyDays: DEMO_WARRANTY_DAYS });
      if (!r.ok) return r;
      const updated = patchQuote(id, r.patch, now);
      return updated ? { ok: true, quote: updated } : { ok: false, error: "Job not found." };
    },

    customerAction(id, action, now = new Date()) {
      const f = find(id);
      if (!f) return { ok: false, error: "Quote not found." };
      const r = applyQuoteAction(f.quote, action, { actor: "customer", now });
      if (!r.ok) return r;
      const updated = patchQuote(id, r.patch, now);
      return updated ? { ok: true, view: toPublicView(updated, f.state.params) } : { ok: false, error: "Quote not found." };
    },

    recordChase(id, now = new Date()) {
      const f = find(id);
      if (!f) return;
      patchQuote(id, { chase_count: f.quote.chase_count + 1, last_chased_at: now.toISOString() }, now);
    },
  };
}
