"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/db/auth";
import { updateMyProfile } from "@/lib/db/profiles";
import { verifyAndStoreUen } from "@/lib/db/uen";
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

  const user = await requireUser();
  try {
    await updateMyProfile(result.value);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save. Please try again.", values: raw };
  }
  // Best effort, max ~4s: if ACRA is unreachable the profile simply stays unverified.
  await verifyAndStoreUen(user.id, result.value.uen);
  redirect("/app");
}
