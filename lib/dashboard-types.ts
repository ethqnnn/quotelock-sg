import type { OwnerAction } from "./status";
import type { Quote } from "./types";
import type { FieldErrors } from "./validation";

/** Raw quick-quote form values (dollars as typed). */
export interface QuoteFormInput {
  customer_name: string;
  customer_phone: string;
  service_scope: string;
  proposed_slot: string;
  total: string;
  deposit: string;
}

export type CreateQuoteResult =
  | { ok: true; quote: Quote }
  | { ok: false; errors?: FieldErrors; message?: string; limitReached?: boolean };

export type OwnerActionResult = { ok: true; quote: Quote } | { ok: false; error: string };

/**
 * What the dashboard UI needs from its data source. The real app passes server actions; the demo
 * sandbox passes localStorage-backed functions with the same shape.
 */
export interface DashboardActions {
  createQuote: (input: QuoteFormInput) => Promise<CreateQuoteResult>;
  ownerAction: (id: string, action: OwnerAction) => Promise<OwnerActionResult>;
  recordChase: (id: string) => Promise<void>;
}
