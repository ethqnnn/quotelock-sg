"use server";

import { after } from "next/server";
import type { CustomerActionResult } from "@/lib/customer-types";
import { notifyOwnerOfPaymentClaim } from "@/lib/db/notifications";
import { attachProof } from "@/lib/db/proofs";
import { applyCustomerAction, reslotPublicQuote } from "@/lib/db/public-quotes";
import { rateLimit } from "@/lib/db/rate-limit";
import { isValidPublicId } from "@/lib/ids";
import { parseSlotKey } from "@/lib/slots";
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

/** "Can't make it? Pick another time": moves the quote through reslot_quote (service role only). */
export async function customerReslotAction(id: string, slotKey: string): Promise<CustomerActionResult> {
  const slot = parseSlotKey(slotKey);
  if (!isValidPublicId(id) || !slot) return { ok: false, error: "Invalid request." };
  if (!(await rateLimit("customer-reslot", 10, 600))) {
    return { ok: false, error: "Too many taps. Please wait a few minutes and try again." };
  }
  const res = await reslotPublicQuote(id, slot);
  return res.ok ? { ok: true, view: res.view } : res;
}

/** "Send your payment screenshot": re-encoded on the server, stored in the private bucket. */
export async function customerProofAction(id: string, form: FormData): Promise<CustomerActionResult> {
  const file = form.get("file");
  if (!isValidPublicId(id) || !(file instanceof File) || file.size === 0) return { ok: false, error: "Invalid request." };
  if (!(await rateLimit("customer-proof", 6, 600))) {
    return { ok: false, error: "Too many uploads. Please wait a few minutes and try again." };
  }
  const res = await attachProof(id, file);
  return res.ok ? { ok: true, view: res.view } : res;
}
