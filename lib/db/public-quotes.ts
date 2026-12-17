import "server-only";

import { toLang } from "@/lib/i18n/langs";
import { isValidPublicId } from "@/lib/ids";
import { applyQuoteAction, type CustomerAction } from "@/lib/status";
import type { PublicMerchant, PublicQuote, PublicQuoteView, Quote } from "@/lib/types";
import { createAdminClient } from "./client";

/**
 * Public (no-login) access to a single quote by its unguessable id.
 * Uses the service role, so this module is the security boundary: it selects ONLY the columns a
 * homeowner needs and never returns owner_id, emails, billing data or any other quote.
 */

const BASE_QUOTE_COLUMNS =
  "id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents, status, created_at, sent_at, deposit_claimed_at, deposit_confirmed_at, balance_claimed_at, job_done_at, fully_paid_at, warranty_expiry, invoice_number";
const SLOT_QUOTE_COLUMNS = `${BASE_QUOTE_COLUMNS}, slot_date, slot_window`;
const PUBLIC_QUOTE_COLUMNS = `${SLOT_QUOTE_COLUMNS}, customer_language`;

/** Postgres "undefined column": the database has not had migration 0005 or 0006 yet. */
const UNDEFINED_COLUMN = "42703";

/** Runs a query with every column, falling back to the columns from before migration 0006, then 0005. */
async function withSlotFallback<T>(run: (columns: string) => PromiseLike<{ data: T | null; error: { code?: string } | null }>) {
  let res = await run(PUBLIC_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(SLOT_QUOTE_COLUMNS);
  if (res.error?.code === UNDEFINED_COLUMN) res = await run(BASE_QUOTE_COLUMNS);
  return res;
}

const PUBLIC_MERCHANT_COLUMNS =
  "company_name, uen, uen_verified, uen_verified_name, paynow_proxy_type, paynow_proxy_value, business_whatsapp, google_review_url, gst_registered, gst_reg_no, default_warranty_days";

interface InternalRow extends PublicQuote {
  owner_id: string;
}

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
    warranty_days: m.default_warranty_days ?? 90,
  };
  return { row, merchant };
}

function toPublic(row: InternalRow): PublicQuote {
  // Explicit copy so a future column added to the select can never leak by accident.
  return {
    id: row.id,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    service_scope: row.service_scope,
    proposed_slot: row.proposed_slot,
    slot_date: row.slot_date ?? null,
    slot_window: row.slot_window ?? null,
    customer_language: toLang(row.customer_language),
    total_cents: row.total_cents,
    deposit_cents: row.deposit_cents,
    status: row.status,
    created_at: row.created_at,
    sent_at: row.sent_at,
    deposit_claimed_at: row.deposit_claimed_at,
    deposit_confirmed_at: row.deposit_confirmed_at,
    balance_claimed_at: row.balance_claimed_at,
    job_done_at: row.job_done_at,
    fully_paid_at: row.fully_paid_at,
    warranty_expiry: row.warranty_expiry,
    invoice_number: row.invoice_number,
  };
}

export async function getPublicQuoteView(id: string): Promise<PublicQuoteView | null> {
  const loaded = await loadInternal(id);
  if (!loaded) return null;
  return { quote: toPublic(loaded.row), merchant: loaded.merchant };
}

export type CustomerActionResult =
  | { ok: true; view: PublicQuoteView; ownerId: string }
  | { ok: false; error: string };

/**
 * Apply a customer action. The status machine runs with actor "customer", so a homeowner can
 * never confirm their own deposit or complete a job. The update is a compare-and-set on status.
 */
export async function applyCustomerAction(id: string, action: CustomerAction): Promise<CustomerActionResult> {
  const loaded = await loadInternal(id);
  if (!loaded) return { ok: false, error: "Quote not found." };

  const result = applyQuoteAction(loaded.row as unknown as Quote, action, { actor: "customer" });
  if (!result.ok) return result;

  const admin = createAdminClient();
  const { data, error } = await withSlotFallback((cols) =>
    admin.from("quotes").update(result.patch).eq("id", id).eq("status", result.from).select(`${cols}, owner_id`).maybeSingle<InternalRow>(),
  );
  if (error) return { ok: false, error: "Something went wrong. Please try again." };
  if (!data) return { ok: false, error: "This quote has just been updated. Please refresh the page." };

  return { ok: true, view: { quote: toPublic(data), merchant: loaded.merchant }, ownerId: data.owner_id };
}
