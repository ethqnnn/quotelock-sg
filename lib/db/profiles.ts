import "server-only";

import { IDENTITY_COLUMNS } from "@/lib/identity-rules";
import type { Profile } from "@/lib/types";
import { createUserClient } from "./client";
import { requireUser } from "./auth";
import { saveMyIdentityFields, type SaveIdentityResult } from "./identity";

/**
 * Columns the contractor may edit with their own login (mirrors the column grants). Since migration
 * 0010 the PayNow, UEN and WhatsApp columns are not among them: saveMyProfile saves those through
 * the identity ledger check.
 */
export type EditableProfileFields = Partial<
  Pick<
    Profile,
    | "company_name"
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
  // A spread can carry columns the type does not allow; the identity columns must go through saveMyProfile.
  if (Object.keys(fields).some((k) => (IDENTITY_COLUMNS as readonly string[]).includes(k))) {
    throw new Error("PayNow, UEN and WhatsApp are saved with saveMyProfile.");
  }
  const user = await requireUser();
  const supabase = await createUserClient();
  const { error } = await supabase.from("profiles").update(fields).eq("id", user.id);
  if (error) throw new Error(`Could not save your settings: ${error.message}`);
}

export type ProfileFields = EditableProfileFields & Partial<Pick<Profile, (typeof IDENTITY_COLUMNS)[number]>>;

/**
 * Saves Settings or the first-send sheet. The PayNow, UEN and WhatsApp columns go through the
 * identity ledger check first (lib/db/identity.ts); if one is held by another account nothing is
 * saved. Everything else is saved with the contractor's own login, under RLS.
 */
export async function saveMyProfile(fields: ProfileFields): Promise<SaveIdentityResult> {
  const user = await requireUser();
  const identity: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    if ((IDENTITY_COLUMNS as readonly string[]).includes(k)) identity[k] = v;
    else rest[k] = v;
  }
  if (Object.keys(identity).length) {
    const r = await saveMyIdentityFields(user.id, identity);
    if (!r.ok) return r;
  }
  if (Object.keys(rest).length) await updateMyProfile(rest as EditableProfileFields);
  return { ok: true };
}
