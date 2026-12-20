"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SUPPORT_EMAIL } from "@/lib/brand";
import { deleteMyAccount } from "@/lib/db/account";
import { getMyProfile, requireUser } from "@/lib/db/auth";
import { saveMyProfile } from "@/lib/db/profiles";
import { UEN_TAKEN_NOTE } from "@/lib/identity-rules";
import { verifyAndStoreUen } from "@/lib/db/uen";
import { validateSettingsBusiness } from "@/lib/business";
import { validatePresets } from "@/lib/presets";
import { validateHttpsUrl, type FieldErrors } from "@/lib/validation";

export interface SettingsState {
  errors?: FieldErrors;
  message?: string;
  saved?: boolean;
  uenNote?: string;
}

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const errors: FieldErrors = {};

  // Business details: all optional here (they are asked for at first send if missing).
  const business = validateSettingsBusiness({
    company_name: get("company_name"),
    uen: get("uen"),
    business_whatsapp: get("business_whatsapp"),
    paynow_proxy_type: get("paynow_proxy_type"),
    paynow_proxy_value: get("paynow_proxy_value"),
  });
  if (!business.ok) Object.assign(errors, business.errors);

  const reviewRaw = get("google_review_url");
  const google_review_url = reviewRaw ? validateHttpsUrl(reviewRaw) : null;
  if (reviewRaw && !google_review_url) errors.google_review_url = "Paste the full https:// link to your Google review page.";

  // Warranty card: Off (0), 30, 90, 180 or Custom (1 to 3650 days). New quotes copy it (migration 0008).
  const custom = get("warranty_choice") === "custom";
  const warrantyRaw = get("default_warranty_days");
  const warranty = warrantyRaw === "" ? (custom ? NaN : 90) : Number(warrantyRaw);
  if (!Number.isInteger(warranty) || warranty < 0 || warranty > 3650) errors.default_warranty_days = "Enter a number of days, e.g. 90.";
  else if (custom && warranty < 1) errors.default_warranty_days = "Enter a number of days from 1 to 3650.";

  const percentRaw = get("deposit_percent");
  const deposit_percent = percentRaw === "" ? 30 : Number(percentRaw);
  if (!Number.isInteger(deposit_percent) || deposit_percent < 0 || deposit_percent > 100) {
    errors.deposit_percent = "Enter a whole percent from 0 to 100, e.g. 30.";
  }

  const gst_registered = formData.get("gst_registered") === "on";
  const digest_enabled = formData.get("digest_enabled") === "on";
  const gst_reg_no = get("gst_reg_no").toUpperCase().slice(0, 20) || null;
  if (gst_registered && !gst_reg_no) errors.gst_reg_no = "Enter your GST registration number.";

  const names = formData.getAll("preset_name").map(String);
  const prices = formData.getAll("preset_price").map(String);
  const presets = validatePresets(names.slice(0, 50).map((name, i) => ({ name, price: prices[i] ?? "" })));
  if (!presets.ok) Object.assign(errors, presets.errors);

  if (Object.keys(errors).length > 0 || !business.ok || !presets.ok) return { errors };

  const user = await requireUser();
  const before = await getMyProfile();
  try {
    // PayNow, UEN and WhatsApp go through the identity ledger: one held by another account is refused
    // and nothing is saved.
    const saved = await saveMyProfile({
      ...business.value,
      google_review_url,
      default_warranty_days: warranty,
      gst_registered,
      gst_reg_no: gst_registered ? gst_reg_no : null,
      digest_enabled,
      deposit_percent,
      service_presets: presets.value,
    });
    if (!saved.ok) return { message: saved.error };
  } catch (e) {
    console.error("saveSettings failed", e instanceof Error ? e.message : e);
    return { message: "Could not save. Please try again." };
  }
  // Re-check ACRA when the UEN changed or was never verified. Never blocks saving.
  const uen = business.value.uen;
  let uenNote: string | undefined;
  if (uen && (before?.uen !== uen || !before?.uen_verified)) {
    const r = await verifyAndStoreUen(user.id, uen);
    uenNote =
      r.status === "taken"
        ? UEN_TAKEN_NOTE
        : r.status === "verified"
        ? `UEN verified with ACRA: ${r.name}.`
        : r.status === "inactive"
          ? `ACRA lists this UEN as "${r.registryStatus}", so it is shown as unverified.`
          : r.status === "not_found"
            ? "We could not find this UEN in ACRA's records, so it is shown as unverified."
            : "ACRA's records could not be reached just now. Your UEN is saved and will show as unverified; save again later to retry.";
  }
  revalidatePath("/app", "layout");
  return { saved: true, uenNote };
}

export interface DeleteAccountState {
  error?: string;
}

/** The word the contractor must type to confirm (also in delete-account-form.tsx). Not exported: "use server" files export only async functions. */
const DELETE_CONFIRM_WORD = "DELETE";

export async function deleteAccountAction(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== DELETE_CONFIRM_WORD) {
    return { error: `Type ${DELETE_CONFIRM_WORD} to confirm.` };
  }
  try {
    await deleteMyAccount();
  } catch (e) {
    console.error("account deletion failed", e);
    return { error: `We could not delete your account just now. Nothing was deleted. Please try again, or email ${SUPPORT_EMAIL}.` };
  }
  redirect("/login?deleted=1");
}
