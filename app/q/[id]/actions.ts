"use server";

import { after } from "next/server";
import type { CustomerActionResult } from "@/lib/customer-types";
import { notifyOwnerOfPaymentClaim } from "@/lib/db/notifications";
import { applyCustomerAction } from "@/lib/db/public-quotes";
import { rateLimit } from "@/lib/db/rate-limit";
import { isValidPublicId } from "@/lib/ids";
import { CUSTOMER_ACTIONS, type CustomerAction } from "@/lib/status";

/**
 * Homeowner actions on a public quote ("I have PayNow'd", "Accept", "I have paid the balance").
 * No login. Validates the id and action, rate limits per IP, and lets the status machine decide.
 */
export async function customerQuoteAction(id: string, action: CustomerAction): Promise<CustomerActionResult> {
  if (!isValidPublicId(id) || !CUSTOMER_ACTIONS.includes(action)) {
    return { ok: false, error: "Invalid request." };
  }
  if (!(await rateLimit("customer-action", 10, 600))) {
    return { ok: false, error: "Too many taps. Please wait a few minutes and try again." };
  }
  const res = await applyCustomerAction(id, action);
  if (!res.ok) return res;

  // Email the contractor after the response is sent, so the homeowner never waits on email.
  if (action === "customer_claim_deposit" || action === "customer_claim_balance") {
    const kind = action === "customer_claim_deposit" ? "deposit" : "balance";
    after(() => notifyOwnerOfPaymentClaim(res.ownerId, res.view.quote, kind));
  }
  return { ok: true, view: res.view };
}
