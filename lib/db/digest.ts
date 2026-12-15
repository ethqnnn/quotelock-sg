import "server-only";

import type { Quote } from "@/lib/types";
import { createAdminClient } from "./client";

export interface DigestRecipient {
  id: string;
  email: string;
  company_name: string;
  /** Singapore date (YYYY-MM-DD) of the last digest sent, or null. */
  last_digest_on: string | null;
  quotes: Pick<Quote, "id" | "customer_name" | "service_scope" | "total_cents" | "deposit_cents" | "status" | "sent_at" | "chase_count">[];
}

/** Contractors who want the digest, with their open quotes (pending or unpaid balance). Cron only. */
export async function listDigestRecipients(): Promise<DigestRecipient[]> {
  const admin = createAdminClient();
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, email, company_name, last_digest_on")
    .eq("digest_enabled", true)
    .not("email", "is", null)
    .not("company_name", "is", null);
  if (error) throw new Error(`digest: could not list profiles: ${error.message}`);
  if (!profiles?.length) return [];

  const ids = profiles.map((p) => p.id as string);
  const quotesByOwner = new Map<string, DigestRecipient["quotes"]>();
  // Page through in chunks so a growing user base never hits the row limit.
  for (let i = 0; i < ids.length; i += 200) {
    const { data: quotes, error: qErr } = await admin
      .from("quotes")
      .select("id, owner_id, customer_name, service_scope, total_cents, deposit_cents, status, sent_at, chase_count")
      .in("owner_id", ids.slice(i, i + 200))
      .in("status", ["pending", "unpaid_balance"])
      .limit(10000);
    if (qErr) throw new Error(`digest: could not list quotes: ${qErr.message}`);
    for (const q of quotes ?? []) {
      const list = quotesByOwner.get(q.owner_id) ?? [];
      list.push(q);
      quotesByOwner.set(q.owner_id, list);
    }
  }

  return profiles
    .filter((p) => quotesByOwner.has(p.id))
    .map((p) => ({
      id: p.id,
      email: p.email,
      company_name: p.company_name,
      last_digest_on: p.last_digest_on ?? null,
      quotes: quotesByOwner.get(p.id)!,
    }));
}

/**
 * Claims the digest for one contractor for a Singapore day (compare-and-set in the database).
 * True only for the one caller that claimed it; false if already claimed that day. Throws on error.
 */
export async function claimDigest(id: string, day: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("claim_digest", { p_id: id, p_day: day });
  if (error) throw new Error(`digest: could not claim ${id}: ${error.message}`);
  return data === true;
}

/** Gives back a claim after a genuine send failure, restoring the previous date. Throws on error. */
export async function releaseDigest(id: string, day: string, previous: string | null): Promise<void> {
  const { error } = await createAdminClient().rpc("release_digest", { p_id: id, p_day: day, p_previous: previous });
  if (error) throw new Error(`digest: could not release ${id}: ${error.message}`);
}
