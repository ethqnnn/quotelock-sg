import type { PayNowProxyType } from "./paynow";
import type { Lang } from "./i18n/langs";
import type { SlotWindow } from "./slots";

export const QUOTE_STATUSES = [
  "pending",
  "deposit_claimed",
  "slot_locked",
  "unpaid_balance",
  "completed",
  "cancelled",
] as const;

export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export type SubscriptionStatus = "free" | "active" | "trialing" | "past_due" | "canceled";

export interface Profile {
  id: string;
  email: string | null;
  company_name: string | null;
  uen: string | null;
  paynow_proxy_type: PayNowProxyType | null;
  paynow_proxy_value: string | null;
  business_whatsapp: string | null;
  google_review_url: string | null;
  default_warranty_days: number;
  gst_registered: boolean;
  gst_reg_no: string | null;
  uen_verified: boolean;
  uen_verified_name: string | null;
  /** The ADMIN_EMAIL account skips the identity ledger (migration 0010). Set by the server only. */
  identity_exempt?: boolean;
  subscription_status: SubscriptionStatus;
  subscription_plan: string | null;
  past_due_since: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  free_jobs_used: number;
  /** Legacy (before migration 0004); no longer used by the app. */
  service_chips: string[];
  /** Default deposit as a percent of the price (migration 0004). */
  deposit_percent: number;
  /** Service chips with default prices (jsonb, migration 0004). Read it through parsePresets(). */
  service_presets: unknown;
  next_invoice_no: number;
  /** App language (migration 0006). */
  ui_language: Lang;
  digest_enabled: boolean;
  referral_code: string | null;
  referred_by: string | null;
  referral_credited: boolean;
  created_at: string;
}

export interface Quote {
  id: string;
  owner_id: string;
  customer_name: string;
  customer_phone: string;
  service_scope: string;
  /** Slot as text. For new quotes, built from slot_date + slot_window; older quotes have free text only. */
  proposed_slot: string;
  /** Structured slot (migration 0005). Both set, or both null. */
  slot_date: string | null;
  slot_window: SlotWindow | null;
  /** Language of the WhatsApp message and the customer page (migration 0006). */
  customer_language: Lang;
  total_cents: number;
  deposit_cents: number;
  status: QuoteStatus;
  created_at: string;
  updated_at: string;
  sent_at: string;
  deposit_claimed_at: string | null;
  deposit_confirmed_at: string | null;
  balance_claimed_at: string | null;
  job_done_at: string | null;
  fully_paid_at: string | null;
  warranty_expiry: string | null;
  invoice_number: string | null;
  last_chased_at: string | null;
  chase_count: number;
  /** End of the 24-hour hold (migration 0007). Null on quotes sent before it: held with no end. */
  hold_until: string | null;
  /** Latest payment screenshot in the private bucket; cleared 90 days after upload. */
  proof_path: string | null;
  /** When the latest screenshot was sent. "Screenshot sent" is derived from this. */
  proof_uploaded_at: string | null;
  proof_count: number;
  /** The slot before the customer last moved it, for "Mrs Tan moved to …". */
  prev_slot_date: string | null;
  prev_slot_window: SlotWindow | null;
  prev_proposed_slot: string | null;
  moved_at: string | null;
  move_count: number;
  /** Days of warranty after the job, copied from the settings when the quote was sent (migration 0008). 0 = no warranty. */
  warranty_days: number;
  /** When the contractor last sent a service reminder for this customer (migration 0009), on their latest completed quote. */
  service_reminded_at: string | null;
}

/** Contractor details safe to show a homeowner. Never includes ids, emails or billing data. */
export interface PublicMerchant {
  company_name: string;
  uen: string | null;
  uen_verified: boolean;
  uen_verified_name: string | null;
  paynow_proxy_type: PayNowProxyType | null;
  paynow_proxy_value: string | null;
  business_whatsapp: string | null;
  google_review_url: string | null;
  gst_registered: boolean;
  gst_reg_no: string | null;
  warranty_days: number;
}

/** A public quote as read on the server, before the phone number is masked. Never sent to a browser. */
export type PublicQuoteSource = Omit<PublicQuote, "customer_phone_masked"> & { customer_phone: string };

/** Quote fields safe to show a homeowner. No owner_id, no chase metadata. */
export interface PublicQuote {
  id: string;
  customer_name: string;
  /** "9123 ••67": the customer page and invoice never get the full number (Phase 7). */
  customer_phone_masked: string;
  service_scope: string;
  proposed_slot: string;
  slot_date: string | null;
  slot_window: SlotWindow | null;
  /** Language of the WhatsApp message and the customer page (migration 0006). */
  customer_language: Lang;
  total_cents: number;
  deposit_cents: number;
  status: QuoteStatus;
  created_at: string;
  sent_at: string;
  deposit_claimed_at: string | null;
  deposit_confirmed_at: string | null;
  balance_claimed_at: string | null;
  job_done_at: string | null;
  fully_paid_at: string | null;
  warranty_expiry: string | null;
  invoice_number: string | null;
  hold_until: string | null;
  proof_uploaded_at: string | null;
  proof_count: number;
  moved_at: string | null;
  move_count: number;
}

/**
 * What the customer may do with the time. Built on the server from the contractor's other quotes
 * (their slots only: never names or any other detail).
 */
export interface SlotAvailability {
  /** The hold has passed and another quote now holds or has locked this slot. */
  taken: boolean;
  /** Open slots to move to, soonest first. Empty when moving is not allowed. */
  openSlots: { date: string; window: SlotWindow }[];
}

export interface PublicQuoteView {
  quote: PublicQuote;
  merchant: PublicMerchant;
  availability: SlotAvailability;
}

export interface NewQuoteInput {
  customer_name: string;
  customer_phone: string;
  service_scope: string;
  proposed_slot: string;
  slot_date: string | null;
  slot_window: SlotWindow | null;
  /** Chosen on the send step. Null lets the database use the contractor's app language. */
  customer_language: Lang | null;
  total_cents: number;
  deposit_cents: number;
}
