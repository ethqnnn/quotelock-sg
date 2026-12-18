import type { CustomerAction } from "./status";
import type { PublicQuoteView } from "./types";

export type CustomerActionResult = { ok: true; view: PublicQuoteView } | { ok: false; error: string };

/** Implemented by a server action for real quotes, and by localStorage in the demo sandbox. */
export type CustomerActionFn = (id: string, action: CustomerAction) => Promise<CustomerActionResult>;

/** Everything the customer page can do. Real quotes: server actions. Demo: localStorage. */
export interface CustomerApi {
  act: CustomerActionFn;
  /** Move to another open slot, given as a slotKey ("2026-12-19.am"). */
  reslot: (id: string, slotKey: string) => Promise<CustomerActionResult>;
  /** Send a payment screenshot (form field "file"). */
  sendProof: (id: string, form: FormData) => Promise<CustomerActionResult>;
}
