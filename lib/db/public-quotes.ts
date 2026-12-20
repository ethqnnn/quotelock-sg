import "server-only";

import { availabilityFor, checkReslot, publicQuote, reslotMessage, RESLOT_MESSAGES, SLOT_GIVEN_AWAY } from "@/lib/customer-slot";
import { toLang } from "@/lib/i18n/langs";
import { isValidPublicId } from "@/lib/ids";
import { slotLabel, type HoldFields, type Slot, type SlotFields } from "@/lib/slots";
import { applyQuoteAction, type CustomerAction } from "@/lib/status";
import { sgDateString } from "@/lib/time";
import type { PublicMerchant, PublicQuote, PublicQuoteSource, PublicQuoteView, Quote, SlotAvailability } from "@/lib/types";
import { createAdminClient } from "./client";

/**
 * Public (no-login) access to a single quote by its unguessable id.
 * Uses the service role, so this module is the security boundary: it selects ONLY the columns a
 * homeowner needs and never returns owner_id, emails, billing data or any other quote.
 */

const BASE_QUOTE_COLUMNS =
  "id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents, status, created_at, sent_at, deposit_claimed_at, deposit_confirmed_at, balance_claimed_at, job_done_at, fully_paid_at, warranty_expiry, invoice_number";
const SLOT_QUOTE_COLUMNS = `${BASE_QUOTE_COLUMNS}, slot_date, slot_window`;
const LANG_QUOTE_COLUMNS = `${SLOT_QUOTE_COLUMNS}, customer_language`;
const PUBLIC_QUOTE_COLUMNS = `${LANG_QUOTE_COLUMNS}, hold_until, proof_uploaded_at, proof_count, moved_at, move_count`;
/** Migration 0008: the warranty the quote was sent with. Read for the customer page, never returned as a quote field. */
const WARRANTY_QUOTE_COLUMNS = `${PUBLIC_QUOTE_COLUMNS}, warranty_days`;

/** Postgres "undefined column": the database has not had migration 0005, 0006 or 0007 yet. */
const UNDEFINED_COLUMN = "42703";

/** Runs a query with every column, falling back to the columns from before migration 0008, 0007, 0006, then 0005. */
async function withSlotFallback<T>(run: (columns: string) => PromiseLike<{ data: T | null; error: { code?: string } | null }>) {
  let res = await run(WARRANTY_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(PUBLIC_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(LANG_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(SLOT_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(BASE_QUOTE_COLUMNS);
  return res;
}

const PUBLIC_MERCHANT_COLUMNS =
  "company_name, uen, uen_verified, uen_verified_name, paynow_proxy_type, paynow_proxy_value, business_whatsapp, google_review_url, gst_registered, gst_reg_no, default_warranty_days";

type InternalRow = PublicQuoteSource & {
  owner_id: string;
  /** Missing before migration 0008: the contractor's current setting is used instead. */
  warranty_days?: number | null;
};

async function loadInternal(id: string): Promise<{ row: InternalRow; merchant: PublicMerchant } | null> {
  if (!isValidPublicId(id)) return null;
  const admin = createAdminClient();
  const { data: row, error } = await withSlotFallback((cols) =>
    admin.from("quotes").select(`${cols}, owner_id`).eq("id", id).maybeSingle<InternalRow>(),
  );
  if (error) throw new Error("Could not load this quote.");
  if (!row) return null;

  const { data: m, error: mErr } = await admin
    .from("profiles")
    .select(PUBLIC_MERCHANT_COLUMNS)
    .eq("id", row.owner_id)
    .maybeSingle<Omit<PublicMerchant, "warranty_days"> & { default_warranty_days: number }>();
  if (mErr || !m) throw new Error("Could not load this quote.");

  const merchant: PublicMerchant = {
    company_name: m.company_name ?? "Your contractor",
    uen: m.uen,
    uen_verified: Boolean(m.uen_verified),
    uen_verified_name: m.uen_verified ? m.uen_verified_name : null,
    paynow_proxy_type: m.paynow_proxy_type,
    paynow_proxy_value: m.paynow_proxy_value,
    business_whatsapp: m.business_whatsapp,
    google_review_url: m.google_review_url,
    gst_registered: Boolean(m.gst_registered),
    gst_reg_no: m.gst_registered ? m.gst_reg_no : null,
    // The quote's own warranty (0008); before that migration, the contractor's current setting.
    warranty_days: typeof row.warranty_days === "number" ? row.warranty_days : (m.default_warranty_days ?? 90),
  };
  return { row, merchant };
}

function toPublic(row: InternalRow): PublicQuote {
  // Explicit copy so a future column added to the select can never leak by accident.
  return publicQuote({ ...row, customer_language: toLang(row.customer_language) });
}

type SlotRow = SlotFields & HoldFields & { id: string };

/**
 * The contractor's quotes from today on, as slots only (id, status, slot, hold). Used to tell the
 * customer whether their time is still theirs and which times are open; nothing else is read.
 */
async function ownerSlots(ownerId: string, now: Date): Promise<SlotRow[]> {
  const admin = createAdminClient();
  const today = sgDateString(now);
  const run = (cols: string) => admin.from("quotes").select(cols).eq("owner_id", ownerId).gte("slot_date", today).returns<SlotRow[]>();
  let res = await run("id, status, slot_date, slot_window, hold_until");
  if (res.error?.code === UNDEFINED_COLUMN) res = await run("id, status, slot_date, slot_window");
  if (res.error) throw new Error("Could not load this quote.");
  return res.data ?? [];
}

async function availability(row: InternalRow, now: Date): Promise<SlotAvailability> {
  if (row.status !== "pending" && row.status !== "deposit_claimed") return { taken: false, openSlots: [] };
  const q = toPublic(row);
  return availabilityFor({ ...q, id: row.id }, await ownerSlots(row.owner_id, now), now);
}

export async function getPublicQuoteView(id: string, now = new Date()): Promise<PublicQuoteView | null> {
  const loaded = await loadInternal(id);
  if (!loaded) return null;
  return { quote: toPublic(loaded.row), merchant: loaded.merchant, availability: await availability(loaded.row, now) };
}

export type CustomerActionResult =
  | { ok: true; view: PublicQuoteView; ownerId: string }
  | { ok: false; error: string };

/**
 * Apply a customer action. The status machine runs with actor "customer", so a homeowner can
 * never confirm their own deposit or complete a job. The update is a compare-and-set on status.
 */
export async function applyCustomerAction(id: string, action: CustomerAction, now = new Date()): Promise<CustomerActionResult> {
  const loaded = await loadInternal(id);
  if (!loaded) return { ok: false, error: "Quote not found." };

  // A pending quote whose hold has passed and whose slot someone else now has cannot be paid for or
  // confirmed: the customer picks another time first.
  if (loaded.row.status === "pending" && (await availability(loaded.row, now)).taken) return { ok: false, error: SLOT_GIVEN_AWAY };

  const result = applyQuoteAction(loaded.row as unknown as Quote, action, { actor: "customer" });
  if (!result.ok) return result;

  const admin = createAdminClient();
  const { data, error } = await withSlotFallback((cols) =>
    admin.from("quotes").update(result.patch).eq("id", id).eq("status", result.from).select(`${cols}, owner_id`).maybeSingle<InternalRow>(),
  );
  if (error) return { ok: false, error: "Something went wrong. Please try again." };
  if (!data) return { ok: false, error: "This quote has just been updated. Please refresh the page." };

  return { ok: true, view: await viewOf(data, loaded.merchant, now), ownerId: data.owner_id };
}

async function viewOf(row: InternalRow, merchant: PublicMerchant, now: Date): Promise<PublicQuoteView> {
  return { quote: toPublic(row), merchant, availability: await availability(row, now) };
}

/**
 * Move the quote to another open slot, from the customer link. The checks run here for a clear answer,
 * then again, under a row lock, in the database function reslot_quote (service role only).
 */
export async function reslotPublicQuote(id: string, slot: Slot, now = new Date()): Promise<CustomerActionResult> {
  const loaded = await loadInternal(id);
  if (!loaded) return { ok: false, error: RESLOT_MESSAGES.RESLOT_NOT_FOUND };
  const check = checkReslot({ ...toPublic(loaded.row), id }, slot, await ownerSlots(loaded.row.owner_id, now), now);
  if (!check.ok) return { ok: false, error: RESLOT_MESSAGES[check.error] };

  const admin = createAdminClient();
  const { error } = await admin.rpc("reslot_quote", {
    p_quote_id: id,
    p_date: slot.date,
    p_window: slot.window,
    // Saved in English, like every proposed_slot: the invoice and the export read it.
    p_proposed_slot: slotLabel(slot),
  });
  if (error) return { ok: false, error: reslotMessage(error.message) ?? "Something went wrong. Please try again." };

  const fresh = await loadInternal(id);
  if (!fresh) return { ok: false, error: RESLOT_MESSAGES.RESLOT_NOT_FOUND };
  return { ok: true, view: await viewOf(fresh.row, fresh.merchant, now), ownerId: fresh.row.owner_id };
}

/** The quote as the customer sees it, plus its owner, for the screenshot upload (lib/db/proofs.ts). */
export async function loadForProof(id: string): Promise<{ quote: PublicQuote; ownerId: string; proofPath: string | null } | null> {
  const loaded = await loadInternal(id);
  if (!loaded) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("quotes").select("proof_path").eq("id", id).maybeSingle<{ proof_path: string | null }>();
  return { quote: toPublic(loaded.row), ownerId: loaded.row.owner_id, proofPath: data?.proof_path ?? null };
}

export async function publicViewAfterProof(id: string, now = new Date()): Promise<PublicQuoteView | null> {
  const loaded = await loadInternal(id);
  return loaded ? viewOf(loaded.row, loaded.merchant, now) : null;
}
