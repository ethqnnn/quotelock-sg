import "server-only";

import { lookupUen, type UenLookup } from "@/lib/acra";
import { serverEnv } from "@/lib/server-env";
import { createAdminClient } from "./client";
import { holdVerifiedUen } from "./identity";
import { rateLimitKey } from "./rate-limit";

/** ACRA lookups per account per hour (Phase 7): saving Settings over and over cannot burn the API quota. */
export const UEN_CHECKS_PER_HOUR = 10;

/**
 * Verify a contractor's UEN with ACRA and store the result. uen_verified is not writable by
 * contractors, so this uses the service role. The update is conditional on the UEN still being the
 * one we checked, so a later edit is never marked verified by a stale lookup.
 * Never throws: verification failure must not block saving a profile.
 */
export async function verifyAndStoreUen(userId: string, uen: string): Promise<UenLookup | { status: "taken" }> {
  if (!(await rateLimitKey(`uen-check:${userId}`, UEN_CHECKS_PER_HOUR, 3600))) {
    return { status: "unknown", reason: "rate_limited" };
  }
  const result = await lookupUen(uen, { apiKey: serverEnv.dataGovApiKey() });
  if (result.status === "unknown") {
    console.warn("UEN lookup unavailable", result.reason);
    return result;
  }
  const verified = result.status === "verified";
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ uen_verified: verified, uen_verified_name: verified ? result.name : null })
    .eq("id", userId)
    .eq("uen", uen);
  if (error) console.error("Could not store UEN verification", error.message);
  // A verified UEN is held in the identity ledger (Phase 9). If another account already holds it,
  // it is stored as unverified here instead.
  if (verified && !error && (await holdVerifiedUen(userId, uen)) === "taken") return { status: "taken" };
  return result;
}
