"use server";

import { redirect } from "next/navigation";
import { updateMyProfile } from "@/lib/db/profiles";
import { validateOnboarding, type FieldErrors } from "@/lib/validation";

export interface OnboardingState {
  errors?: FieldErrors;
  message?: string;
  values?: Record<string, string>;
}

export async function completeOnboarding(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const raw = Object.fromEntries(
    ["company_name", "uen", "business_whatsapp", "paynow_proxy_type", "paynow_proxy_value"].map((k) => [
      k,
      String(formData.get(k) ?? ""),
    ]),
  );
  const result = validateOnboarding(raw);
  if (!result.ok) return { errors: result.errors, values: raw };

  try {
    await updateMyProfile(result.value);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save. Please try again.", values: raw };
  }
  redirect("/app");
}
