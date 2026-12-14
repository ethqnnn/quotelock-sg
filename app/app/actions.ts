"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { CreateQuoteResult, OwnerActionResult, QuoteFormInput } from "@/lib/dashboard-types";
import { getMyProfile, requireUser } from "@/lib/db/auth";
import { logEvent } from "@/lib/db/events";
import { createQuote, FreeLimitError, getMyQuote, recordChase, updateMyQuoteStatus } from "@/lib/db/quotes";
import { canCreateQuote } from "@/lib/pipeline";
import { applyQuoteAction, OWNER_ACTIONS, type OwnerAction } from "@/lib/status";
import { validateNewQuote } from "@/lib/validation";

export async function createQuoteAction(input: QuoteFormInput): Promise<CreateQuoteResult> {
  await requireUser();
  const profile = await getMyProfile();
  if (!profile?.company_name) return { ok: false, message: "Please finish setting up your business first." };
  if (!canCreateQuote(profile)) return { ok: false, limitReached: true };

  const v = validateNewQuote(input as unknown as Record<string, unknown>);
  if (!v.ok) return { ok: false, errors: v.errors };

  try {
    const quote = await createQuote(v.value);
    // Activation metric: the first real quote sent to a customer (recorded once per contractor).
    if (profile.free_jobs_used === 0) after(() => logEvent("first_quote_sent", { userId: profile.id, quoteId: quote.id }));
    revalidatePath("/app");
    return { ok: true, quote };
  } catch (e) {
    if (e instanceof FreeLimitError) return { ok: false, limitReached: true };
    console.error("createQuote failed", e);
    return { ok: false, message: "Could not save the quote. Check your connection and try again." };
  }
}

export async function ownerQuoteAction(id: string, action: OwnerAction): Promise<OwnerActionResult> {
  await requireUser();
  if (!OWNER_ACTIONS.includes(action)) return { ok: false, error: "Unknown action." };

  const quote = await getMyQuote(id);
  if (!quote) return { ok: false, error: "Job not found." };
  const profile = await getMyProfile();

  const result = applyQuoteAction(quote, action, { actor: "owner", warrantyDays: profile?.default_warranty_days ?? 90 });
  if (!result.ok) return result;

  const updated = await updateMyQuoteStatus(id, result.from, result.patch);
  if (!updated) return { ok: false, error: "This job was just updated. Refresh to see the latest status." };
  if (action === "owner_confirm_deposit" && updated.deposit_cents > 0) {
    after(() => logEvent("first_deposit_confirmed", { userId: updated.owner_id, quoteId: updated.id }));
  }
  revalidatePath("/app");
  return { ok: true, quote: updated };
}

export async function chaseQuoteAction(id: string): Promise<void> {
  const quote = await getMyQuote(id);
  if (!quote) return;
  await recordChase(id, quote.chase_count);
  revalidatePath("/app");
}
