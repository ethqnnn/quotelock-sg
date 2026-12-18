"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { hasBusinessBasics, impliedFromBasics, validateBusinessBasics, type BusinessBasics } from "@/lib/business";
import type { CreateQuoteResult, OwnerActionResult, QuoteFormInput, SaveBusinessResult, SavePresetsResult } from "@/lib/dashboard-types";
import { getMyProfile, requireUser } from "@/lib/db/auth";
import { logEvent } from "@/lib/db/events";
import { updateMyProfile } from "@/lib/db/profiles";
import { verifyAndStoreUen } from "@/lib/db/uen";
import { createQuote, FreeLimitError, getMyQuote, isMySlotTaken, markMyQuoteReminded, recordChase, updateMyQuoteStatus } from "@/lib/db/quotes";
import { checkPresetList } from "@/lib/presets";
import { isLang } from "@/lib/i18n/langs";
import { canCreateQuote } from "@/lib/pipeline";
import { applyQuoteAction, OWNER_ACTIONS, type OwnerAction } from "@/lib/status";
import { validateNewQuote } from "@/lib/validation";

const SLOT_TAKEN_MESSAGE = "That slot is already held or booked. Pick an open one.";

export async function createQuoteAction(input: QuoteFormInput): Promise<CreateQuoteResult> {
  await requireUser();
  const profile = await getMyProfile();
  if (!profile) return { ok: false, message: "Your account is not ready yet. Please sign in again." };
  // The QR on the customer page needs a payee name and a PayNow ID. Asked for once, at first send.
  if (!hasBusinessBasics(profile)) return { ok: false, needsBusiness: true };
  if (!canCreateQuote(profile)) return { ok: false, limitReached: true };

  const v = validateNewQuote(input as unknown as Record<string, unknown>);
  if (!v.ok) return { ok: false, errors: v.errors };
  const { slot_date, slot_window } = v.value;
  if (slot_date && slot_window && (await isMySlotTaken({ date: slot_date, window: slot_window }))) {
    return { ok: false, errors: { proposed_slot: SLOT_TAKEN_MESSAGE } };
  }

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

/** The one-time business sheet shown at first send: business name and PayNow mobile or UEN. */
export async function saveBusinessAction(input: BusinessBasics): Promise<SaveBusinessResult> {
  const user = await requireUser();
  const v = validateBusinessBasics(input as unknown as Record<string, unknown>);
  if (!v.ok) return { ok: false, errors: v.errors };
  const profile = await getMyProfile();
  const implied = profile ? impliedFromBasics(v.value, profile) : {};
  try {
    await updateMyProfile({ ...v.value, ...implied });
  } catch (e) {
    console.error("saveBusiness failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Could not save. Check your connection and try again." };
  }
  // A PayNow UEN doubles as the business UEN: check it with ACRA in the background (never blocks sending).
  if (implied.uen) after(() => verifyAndStoreUen(user.id, implied.uen!));
  revalidatePath("/app", "layout");
  return { ok: true };
}

export async function ownerQuoteAction(id: string, action: OwnerAction): Promise<OwnerActionResult> {
  await requireUser();
  if (!OWNER_ACTIONS.includes(action)) return { ok: false, error: "Unknown action." };

  const quote = await getMyQuote(id);
  if (!quote) return { ok: false, error: "Job not found." };
  // Each quote keeps the warranty it was sent with (migration 0008), even if the setting changes later.
  const result = applyQuoteAction(quote, action, { actor: "owner", warrantyDays: quote.warranty_days });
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

/** The price list, edited from New quote: rename, change a price, remove, or "Save to my price list". */
export async function savePresetsAction(presets: unknown): Promise<SavePresetsResult> {
  await requireUser();
  const checked = checkPresetList(presets);
  if (!checked.ok) return { ok: false, message: checked.message };
  try {
    await updateMyProfile({ service_presets: checked.value });
  } catch (e) {
    console.error("savePresets failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Could not save your price list. Check your connection and try again." };
  }
  revalidatePath("/app", "layout");
  return { ok: true, presets: checked.value };
}

/** "Remind" in Repeat business: WhatsApp opens on the phone; this remembers it for 30 days. */
export async function markRemindedAction(id: string): Promise<OwnerActionResult> {
  await requireUser();
  try {
    const quote = await markMyQuoteReminded(id);
    if (!quote) return { ok: false, error: "Job not found." };
    revalidatePath("/app");
    return { ok: true, quote };
  } catch (e) {
    console.error("markReminded failed", e instanceof Error ? e.message : e);
    return { ok: false, error: "Could not save the reminder. Please try again." };
  }
}

/** The app language (migration 0006). The switch updates the screen first; this saves it. */
export async function setUiLanguageAction(lang: string): Promise<{ ok: boolean }> {
  await requireUser();
  if (!isLang(lang)) return { ok: false };
  try {
    await updateMyProfile({ ui_language: lang });
  } catch (e) {
    console.error("setUiLanguage failed", e instanceof Error ? e.message : e);
    return { ok: false };
  }
  revalidatePath("/app", "layout");
  return { ok: true };
}
