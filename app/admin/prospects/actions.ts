"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/db/admin";
import { insertProspects, setProspectContacted } from "@/lib/db/prospects";
import { isUuid, parseProspectCsv, validateProspect } from "@/lib/prospects";
import type { FieldErrors } from "@/lib/validation";

export interface AddProspectState {
  errors?: FieldErrors;
  message?: string;
  added?: number;
  /** Echoed back on errors so the form keeps what was typed. */
  values?: Record<string, string>;
}

export async function addProspectAction(_prev: AddProspectState, formData: FormData): Promise<AddProspectState> {
  await requireAdmin();
  const raw = Object.fromEntries(["company", "uen", "phone", "email", "reviewUrl", "trade"].map((k) => [k, String(formData.get(k) ?? "")]));
  const v = validateProspect(raw);
  if (!v.ok) return { errors: v.errors, values: raw };
  try {
    await insertProspects([v.value]);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save.", values: raw };
  }
  revalidatePath("/admin/prospects");
  return { added: 1 };
}

export interface BulkImportState {
  added?: number;
  rowErrors?: { line: number; message: string }[];
  message?: string;
  /** Echoed back when nothing was saved, so the pasted text is not lost. */
  csv?: string;
}

export async function bulkImportAction(_prev: BulkImportState, formData: FormData): Promise<BulkImportState> {
  await requireAdmin();
  const text = String(formData.get("csv") ?? "");
  if (!text.trim()) return { message: "Paste at least one row." };
  if (text.length > 500_000) return { message: "That is too much text. Paste up to 500 rows at a time.", csv: text };
  const { rows, errors } = parseProspectCsv(text);
  let added = 0;
  try {
    added = await insertProspects(rows);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not save.", rowErrors: errors, csv: text };
  }
  revalidatePath("/admin/prospects");
  return { added, rowErrors: errors };
}

export async function setContactedAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return;
  await setProspectContacted(id, formData.get("contacted") === "1");
  revalidatePath("/admin/prospects");
}
