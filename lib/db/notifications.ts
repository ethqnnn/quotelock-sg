import "server-only";

import { buildPaymentClaimEmail } from "@/lib/email-templates";
import { sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { balanceCents } from "@/lib/money";
import type { PublicQuote } from "@/lib/types";
import { createAdminClient } from "./client";

/** Email the contractor that a homeowner says they paid. Never throws. */
export async function notifyOwnerOfPaymentClaim(ownerId: string, quote: PublicQuote, kind: "deposit" | "balance"): Promise<void> {
  try {
    const { data } = await createAdminClient().from("profiles").select("email, company_name").eq("id", ownerId).maybeSingle<{
      email: string | null;
      company_name: string | null;
    }>();
    if (!data?.email) return;
    const email = buildPaymentClaimEmail({
      companyName: data.company_name ?? "your business",
      customerName: quote.customer_name,
      amountCents: kind === "deposit" ? quote.deposit_cents : balanceCents(quote.total_cents, quote.deposit_cents),
      invoiceNumber: quote.invoice_number,
      kind,
      siteUrl: publicEnv.siteUrl(),
    });
    await sendEmail({ to: data.email, ...email, idempotencyKey: `claim-${kind}-${quote.id}-${quote.deposit_claimed_at ?? quote.balance_claimed_at}` });
  } catch (e) {
    console.error("notifyOwnerOfPaymentClaim failed", e);
  }
}
