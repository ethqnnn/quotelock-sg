import "server-only";

/**
 * Phase 9: the identity ledger (migration 0010). One business, one set of 10 free jobs.
 * The rules are in lib/identity-rules.ts; the database enforces the counts (quotes_before_insert)
 * and the one-holder rule (link_identity, under row locks). Everything here uses the service role:
 * contractors cannot read the ledger or write their PayNow, UEN and WhatsApp columns.
 *
 * Works before 0010 is run: a missing table or function is treated as "nothing to check".
 */
import { identityHash, type IdentityKind } from "@/lib/identity-hash";
import { heldUen, identifiersOf, IDENTITY_TAKEN, phonesOf, type Identifier, type IdentityProfile } from "@/lib/identity-rules";
import { serverEnv } from "@/lib/server-env";
import type { Profile } from "@/lib/types";
import { createAdminClient } from "./client";

export type LinkResult = "linked" | "taken" | "unverified" | "exempt" | "no_profile";

const NOT_MIGRATED = /does not exist|could not find the (table|function)|schema cache/i;

function hashOf(id: Identifier): string {
  return identityHash(id.kind, id.value, serverEnv.identityHashSecret());
}

async function link(profileId: string, id: Identifier): Promise<LinkResult | "skipped"> {
  const { data, error } = await createAdminClient().rpc("link_identity", { p_profile: profileId, p_hash: hashOf(id), p_kind: id.kind });
  if (error) {
    if (NOT_MIGRATED.test(error.message)) return "skipped";
    throw new Error(`link_identity: ${error.message}`);
  }
  return data as LinkResult;
}

type LedgerProfile = IdentityProfile & Pick<Profile, "id" | "created_at"> & { identity_exempt?: boolean };

async function loadProfile(userId: string): Promise<LedgerProfile | null> {
  const { data, error } = await createAdminClient().from("profiles").select("*").eq("id", userId).maybeSingle<LedgerProfile>();
  if (error) throw new Error(`load profile: ${error.message}`);
  return data;
}

export interface EnsureResult {
  ok: boolean;
  /** The email's result: "taken" means another active account holds this mailbox. */
  email?: LinkResult | "skipped";
  /** Kinds of other identifiers another account holds (left unlinked). */
  taken: IdentityKind[];
}

/**
 * Registers every identifier the account has (email, phones, verified UEN), at sign-in and before a
 * send. The ADMIN_EMAIL account is marked exempt instead. Idempotent. Never throws: on failure
 * (missing secret, database down) it logs and returns ok: false, and the database then refuses free
 * quotes with IDENTITY_NOT_READY rather than letting them through.
 */
export async function ensureIdentity(userId: string): Promise<EnsureResult> {
  try {
    const p = await loadProfile(userId);
    if (!p) return { ok: false, taken: [] };
    const adminEmail = serverEnv.adminEmail();
    if (adminEmail && p.email?.trim().toLowerCase() === adminEmail) {
      if (!p.identity_exempt) {
        const { error } = await createAdminClient().from("profiles").update({ identity_exempt: true }).eq("id", userId);
        if (error && !NOT_MIGRATED.test(error.message)) throw new Error(error.message);
      }
      return { ok: true, email: "exempt", taken: [] };
    }
    const taken: IdentityKind[] = [];
    let email: LinkResult | "skipped" | undefined;
    for (const id of identifiersOf(p)) {
      const r = await link(userId, id);
      if (id.kind === "email") email = r;
      if (r === "taken") taken.push(id.kind);
    }
    return { ok: true, email, taken };
  } catch (e) {
    console.error("ensureIdentity failed", e instanceof Error ? e.message : e);
    return { ok: false, taken: [] };
  }
}

type IdentityFields = Pick<Profile, "uen" | "paynow_proxy_type" | "paynow_proxy_value" | "business_whatsapp">;

/** Ledger rows another active account holds, among these codes. */
async function heldByOthers(userId: string, hashes: string[]): Promise<boolean> {
  if (!hashes.length) return false;
  const { data, error } = await createAdminClient()
    .from("identity_ledger")
    .select("profile_id")
    .in("identity_hash", hashes)
    .not("profile_id", "is", null)
    .neq("profile_id", userId);
  if (error) {
    if (NOT_MIGRATED.test(error.message)) return false;
    throw new Error(`ledger check: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

export type SaveIdentityResult = { ok: true } | { ok: false; error: string };

/**
 * Saves the PayNow, UEN and WhatsApp columns for the signed-in contractor (the caller has checked
 * who they are). Refuses, saving nothing, if a phone number or UEN is held by another active account.
 * A UEN held elsewhere is one that passed the ACRA lookup there; an unverified one blocks nobody.
 * Numbers no longer on the account are released (their counts stay in the ledger).
 */
export async function saveMyIdentityFields(userId: string, next: Partial<IdentityFields>): Promise<SaveIdentityResult> {
  const before = await loadProfile(userId);
  if (!before) return { ok: false, error: "Your account is not ready yet. Please sign in again." };
  const merged = { ...before, ...next };
  const exempt = Boolean(before.identity_exempt);

  const phones = phonesOf(merged).map((value) => hashOf({ kind: "phone", value }));
  // A UEN another account holds (verified there) blocks saving it here, as the business UEN or as the
  // PayNow UEN, whether or not it is verified on this account.
  const uenHash = (v: string | null | undefined) => (v ? hashOf({ kind: "uen", value: v.replace(/\s+/g, "").toUpperCase() }) : null);
  const uens = [uenHash(merged.uen), merged.paynow_proxy_type === "uen" ? uenHash(merged.paynow_proxy_value) : null].filter((h): h is string => h !== null);
  if (!exempt && (await heldByOthers(userId, [...phones, ...uens]))) return { ok: false, error: IDENTITY_TAKEN };

  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update(next).eq("id", userId);
  if (error) throw new Error(`Could not save your settings: ${error.message}`);
  if (exempt) return { ok: true };

  // Hold the new numbers. Another account may have taken one since the check: then put the
  // columns back as they were and refuse.
  for (const value of phonesOf(merged)) {
    if ((await link(userId, { kind: "phone", value })) === "taken") {
      const restore: Partial<IdentityFields> = {};
      for (const k of Object.keys(next) as (keyof IdentityFields)[]) (restore as Record<string, unknown>)[k] = before[k];
      await admin.from("profiles").update(restore).eq("id", userId);
      return { ok: false, error: IDENTITY_TAKEN };
    }
  }
  // The UEN stays held only if it did not change (a changed UEN is unverified until the lookup passes).
  const sameUen = next.uen === undefined || next.uen === before.uen;
  const keptUen = sameUen ? heldUen(before) : null;
  await releaseOld(userId, phones, keptUen ? [hashOf({ kind: "uen", value: keptUen })] : []);
  return { ok: true };
}

/** Lets go of phone and UEN codes the account no longer has. Email codes are kept for good. */
async function releaseOld(userId: string, phoneHashes: string[], uenHashes: string[]): Promise<void> {
  const keep = [...phoneHashes, ...uenHashes];
  let q = createAdminClient().from("identity_ledger").update({ profile_id: null }).eq("profile_id", userId).neq("kind", "email");
  if (keep.length) q = q.not("identity_hash", "in", `(${keep.join(",")})`);
  const { error } = await q;
  if (error && !NOT_MIGRATED.test(error.message)) throw new Error(`release identifiers: ${error.message}`);
}

/**
 * After the ACRA lookup marks a UEN verified: hold it. If another account already holds it, it is
 * stored as unverified here instead and "taken" is returned (support resolves genuine disputes).
 */
export async function holdVerifiedUen(userId: string, uen: string): Promise<"held" | "taken" | "skipped"> {
  try {
    const r = await link(userId, { kind: "uen", value: uen.replace(/\s+/g, "").toUpperCase() });
    if (r !== "taken") return r === "linked" ? "held" : "skipped";
    await createAdminClient().from("profiles").update({ uen_verified: false, uen_verified_name: null }).eq("id", userId).eq("uen", uen);
    return "taken";
  } catch (e) {
    console.error("holdVerifiedUen failed", e instanceof Error ? e.message : e);
    return "skipped";
  }
}

/** A profile this young, with no jobs, is a sign-up rather than a sign-in (same window as the welcome email). */
const NEW_ACCOUNT_MS = 15 * 60 * 1000;

/**
 * At sign-in (/auth/confirm): registers the account's identifiers. A brand-new account whose mailbox
 * already belongs to another account (a Gmail variant: dots or a +tag) is a duplicate sign-up: it is
 * deleted (it has nothing in it yet) and "duplicate_signup" is returned. An existing account is never
 * deleted or blocked here; at worst it cannot send free quotes until support helps.
 */
export async function registerAtSignIn(userId: string, now: Date = new Date()): Promise<"ok" | "duplicate_signup"> {
  const r = await ensureIdentity(userId);
  if (r.email !== "taken") return "ok";
  try {
    const p = await loadProfile(userId);
    const fresh = p && now.getTime() - new Date(p.created_at).getTime() < NEW_ACCOUNT_MS && (p as Profile).free_jobs_used === 0;
    if (!fresh) return "ok";
    const { count } = await createAdminClient().from("quotes").select("id", { count: "exact", head: true }).eq("owner_id", userId);
    if ((count ?? 0) > 0) return "ok";
    const { error } = await createAdminClient().auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return "duplicate_signup";
  } catch (e) {
    console.error("registerAtSignIn failed", e instanceof Error ? e.message : e);
    return "ok";
  }
}
