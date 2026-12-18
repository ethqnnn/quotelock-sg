import "server-only";

import { canSendProof, MAX_PROOFS, PROOF_MAX_BYTES, sniffImageType } from "@/lib/customer-slot";
import { reencodeProof } from "@/lib/proof-image";
import type { PublicQuoteView } from "@/lib/types";
import { createAdminClient } from "./client";
import { loadForProof, publicViewAfterProof } from "./public-quotes";

/**
 * Payment screenshots (migration 0007). The bucket is private with no Storage policies: only this
 * server (service role) writes or reads it. Every upload is decoded and re-encoded, which drops EXIF
 * and location data; the original bytes are never stored.
 */

export const PROOF_BUCKET = "payment-proofs";
/** Files are removed this long after upload by the daily cron. */
export const PROOF_KEEP_DAYS = 90;

export type ProofResult = { ok: true; view: PublicQuoteView; ownerId: string } | { ok: false; error: string };

export const PROOF_ERRORS = {
  notFound: "Quote not found.",
  notNow: "You can send a screenshot after tapping \u201cI've paid\u201d.",
  limit: `You have sent ${MAX_PROOFS} screenshots already. Please message the contractor on WhatsApp.`,
  tooBig: "That picture is over 5 MB. Please send a smaller screenshot.",
  type: "Please send a JPG, PNG or WebP picture.",
  failed: "The screenshot could not be sent. Please try again.",
} as const;

export async function attachProof(id: string, file: File): Promise<ProofResult> {
  const loaded = await loadForProof(id);
  if (!loaded) return { ok: false, error: PROOF_ERRORS.notFound };
  const { quote, ownerId, proofPath } = loaded;
  if (quote.proof_count >= MAX_PROOFS) return { ok: false, error: PROOF_ERRORS.limit };
  if (!canSendProof(quote)) return { ok: false, error: PROOF_ERRORS.notNow };
  if (file.size > PROOF_MAX_BYTES) return { ok: false, error: PROOF_ERRORS.tooBig };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffImageType(bytes)) return { ok: false, error: PROOF_ERRORS.type };
  let jpeg: Buffer;
  try {
    jpeg = await reencodeProof(bytes);
  } catch {
    return { ok: false, error: PROOF_ERRORS.type };
  }

  const admin = createAdminClient();
  const path = `${ownerId}/${id}-${Date.now()}.jpg`;
  const up = await admin.storage.from(PROOF_BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
  if (up.error) {
    console.error("proof upload failed", up.error.message);
    return { ok: false, error: PROOF_ERRORS.failed };
  }

  // Compare-and-set on the count, so two uploads at once cannot get past the limit of 3.
  const { data, error } = await admin
    .from("quotes")
    .update({ proof_path: path, proof_uploaded_at: new Date().toISOString(), proof_count: quote.proof_count + 1 })
    .eq("id", id)
    .eq("proof_count", quote.proof_count)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    await admin.storage.from(PROOF_BUCKET).remove([path]);
    return { ok: false, error: PROOF_ERRORS.failed };
  }
  // Keep only the latest screenshot.
  if (proofPath) await admin.storage.from(PROOF_BUCKET).remove([proofPath]);

  const view = await publicViewAfterProof(id);
  return view ? { ok: true, view, ownerId } : { ok: false, error: PROOF_ERRORS.notFound };
}

/** A short-lived link to a screenshot, for its owner (the caller checks ownership first). */
export async function signedProofUrl(path: string): Promise<string | null> {
  const { data, error } = await createAdminClient().storage.from(PROOF_BUCKET).createSignedUrl(path, 120);
  return error ? null : data.signedUrl;
}

/**
 * Daily cron: delete screenshots uploaded more than 90 days ago and clear proof_path. proof_uploaded_at
 * stays, so the job still shows that a screenshot was sent. Returns how many files were removed.
 */
export async function purgeOldProofs(now = new Date()): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(now.getTime() - PROOF_KEEP_DAYS * 86_400_000).toISOString();
  const { data, error } = await admin
    .from("quotes")
    .select("id, proof_path")
    .not("proof_path", "is", null)
    .lt("proof_uploaded_at", cutoff)
    .limit(500)
    .returns<{ id: string; proof_path: string }[]>();
  if (error || !data?.length) return 0;
  const rm = await admin.storage.from(PROOF_BUCKET).remove(data.map((r) => r.proof_path));
  if (rm.error) {
    console.error("proof purge failed", rm.error.message);
    return 0;
  }
  await admin.from("quotes").update({ proof_path: null }).in("id", data.map((r) => r.id));
  return data.length;
}
