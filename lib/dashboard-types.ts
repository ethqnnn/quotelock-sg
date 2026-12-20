import type { BusinessBasics } from "./business";
import type { ServicePreset } from "./presets";
import type { OwnerAction } from "./status";
import type { Quote, QuoteStatus } from "./types";
import type { JobsCursor } from "./working-set";
import type { FieldErrors } from "./validation";

/** Raw quick-quote form values (dollars as typed). */
export interface QuoteFormInput {
  customer_name: string;
  customer_phone: string;
  service_scope: string;
  proposed_slot: string;
  /** Structured slot: YYYY-MM-DD and am/pm/eve. When set, proposed_slot is rebuilt from them. */
  slot_date?: string;
  slot_window?: string;
  /** en, zh, ms or ta: the WhatsApp message and the customer page's language. */
  customer_language?: string;
  total: string;
  deposit: string;
}

export type CreateQuoteResult =
  | { ok: true; quote: Quote }
  | {
      ok: false;
      errors?: FieldErrors;
      message?: string;
      limitReached?: boolean;
      /** Business name or PayNow ID missing: show the one-time business sheet, then retry. */
      needsBusiness?: boolean;
    };

export type SaveBusinessResult = { ok: true } | { ok: false; errors?: FieldErrors; message?: string };

/** On a refusal, `quote` (when present) is the job as it is now, so the card can refresh. */
export type OwnerActionResult = { ok: true; quote: Quote } | { ok: false; error: string; quote?: Quote };

export type OlderJobsResult = { ok: true; quotes: Quote[]; olderCursor: JobsCursor | null } | { ok: false; error: string };

export type SavePresetsResult = { ok: true; presets: ServicePreset[] } | { ok: false; message: string };

/**
 * What the dashboard UI needs from its data source. The real app passes server actions; the demo
 * sandbox passes localStorage-backed functions with the same shape.
 */
export interface DashboardActions {
  createQuote: (input: QuoteFormInput) => Promise<CreateQuoteResult>;
  /**
   * A money or status button. `seenStatus` is the status the card showed when it was tapped: the
   * server refuses if the job has moved on since (another tab, another device, the customer).
   */
  ownerAction: (id: string, action: OwnerAction, seenStatus?: QuoteStatus) => Promise<OwnerActionResult>;
  recordChase: (id: string) => Promise<void>;
  /** Saves the first-send business sheet (business name + PayNow ID). */
  saveBusiness: (input: BusinessBasics) => Promise<SaveBusinessResult>;
  /** The price list, edited from New quote (⋯ menu and "Something else"). */
  savePresets: (presets: ServicePreset[]) => Promise<SavePresetsResult>;
  /** "Remind" in Repeat business: stamps the customer's latest completed quote (migration 0009). */
  markReminded: (id: string) => Promise<OwnerActionResult>;
  /** "Show older jobs" in the Jobs list (the real app only; the demo has every job loaded). */
  loadOlderJobs?: (after: JobsCursor) => Promise<OlderJobsResult>;
}
