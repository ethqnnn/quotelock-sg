import "server-only";

import type { Profile } from "@/lib/types";
import { createUserClient } from "./client";
import { requireUser } from "./auth";

/** Columns the contractor may edit themselves (mirrors the column grants in the migration). */
export type EditableProfileFields = Partial<
  Pick<
    Profile,
    | "company_name"
    | "uen"
    | "paynow_proxy_type"
    | "paynow_proxy_value"
    | "business_whatsapp"
    | "google_review_url"
    | "default_warranty_days"
    | "gst_registered"
    | "gst_reg_no"
    | "digest_enabled"
    | "deposit_percent"
    | "service_presets"
    | "ui_language"
  >
>;

export async function updateMyProfile(fields: EditableProfileFields): Promise<void> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { error } = await supabase.from("profiles").update(fields).eq("id", user.id);
  if (error) throw new Error(`Could not save your settings: ${error.message}`);
}
