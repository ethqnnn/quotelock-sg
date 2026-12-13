import "server-only";

import { lookupUen, type UenLookup } from "@/lib/acra";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "./client";

/**
 * Verify a contractor's UEN with ACRA and store the result. uen_verified is not writable by
 * contractors, so this uses the service role. The update is conditional on the UEN still being the
 * one we checked, so a later edit is never marked verified by a stale lookup.
 * Never throws: verification failure must not block saving a profile.
 */
export async function verifyAndStoreUen(userId: string, uen: string): Promise<UenLookup> {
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
  return result;
}
