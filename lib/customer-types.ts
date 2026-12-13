import type { CustomerAction } from "./status";
import type { PublicQuoteView } from "./types";

export type CustomerActionResult = { ok: true; view: PublicQuoteView } | { ok: false; error: string };

/** Implemented by a server action for real quotes, and by localStorage in the demo sandbox. */
export type CustomerActionFn = (id: string, action: CustomerAction) => Promise<CustomerActionResult>;
