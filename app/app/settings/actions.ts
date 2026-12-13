"use server";

import { revalidatePath } from "next/cache";
import { updateMyProfile } from "@/lib/db/profiles";
import { validateHttpsUrl, validateOnboarding, type FieldErrors } from "@/lib/validation";

export interface SettingsState {
  errors?: FieldErrors;
  message?: string;
  saved?: boolean;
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

  try {
    await updateMyProfile({
      ...core.value,
      google_review_url,
      default_warranty_days: warranty,
      gst_registered,
      gst_reg_no: gst_registered ? gst_reg_no : null,
      service_chips,
    });
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save. Please try again." };
  }
  revalidatePath("/app", "layout");
  return { saved: true };
}
