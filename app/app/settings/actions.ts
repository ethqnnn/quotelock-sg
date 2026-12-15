"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SUPPORT_EMAIL } from "@/lib/brand";
import { deleteMyAccount } from "@/lib/db/account";
import { getMyProfile, requireUser } from "@/lib/db/auth";
import { updateMyProfile } from "@/lib/db/profiles";
import { verifyAndStoreUen } from "@/lib/db/uen";
import { validateHttpsUrl, validateOnboarding, type FieldErrors } from "@/lib/validation";

export interface SettingsState {
  errors?: FieldErrors;
  message?: string;
  saved?: boolean;
  uenNote?: string;
}

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const errors: FieldErrors = {};

  const core = validateOnboarding({
    company_name: get("company_name"),
    uen: get("uen"),
    business_whatsapp: get("business_whatsapp"),
    paynow_proxy_type: get("paynow_proxy_type"),
    paynow_proxy_value: get("paynow_proxy_value"),
  });
  if (!core.ok) Object.assign(errors, core.errors);

  const reviewRaw = get("google_review_url");
  const google_review_url = reviewRaw ? validateHttpsUrl(reviewRaw) : null;
  if (reviewRaw && !google_review_url) errors.google_review_url = "Paste the full https:// link to your Google review page.";

  const warranty = Number(get("default_warranty_days"));
  if (!Number.isInteger(warranty) || warranty < 0 || warranty > 3650) errors.default_warranty_days = "Enter a number of days, e.g. 90.";

  const gst_registered = formData.get("gst_registered") === "on";
  const digest_enabled = formData.get("digest_enabled") === "on";
  const gst_reg_no = get("gst_reg_no").toUpperCase() || null;
  if (gst_registered && !gst_reg_no) errors.gst_reg_no = "Enter your GST registration number.";

  const service_chips = get("service_chips")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((s) => s.slice(0, 60));
  if (service_chips.length === 0) errors.service_chips = "Add at least one service.";

  if (Object.keys(errors).length > 0 || !core.ok) return { errors };

  const user = await requireUser();
  const before = await getMyProfile();
  try {
    await updateMyProfile({
      ...core.value,
      google_review_url,
      default_warranty_days: warranty,
      gst_registered,
      gst_reg_no: gst_registered ? gst_reg_no : null,
      service_chips,
      digest_enabled,
    });
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save. Please try again." };
  }
  // Re-check ACRA when the UEN changed or was never verified. Never blocks saving.
  let uenNote: string | undefined;
  if (before?.uen !== core.value.uen || !before?.uen_verified) {
    const r = await verifyAndStoreUen(user.id, core.value.uen);
    uenNote =
      r.status === "verified"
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
