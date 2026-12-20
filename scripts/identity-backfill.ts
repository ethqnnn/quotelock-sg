/**
 * Phase 9: registers every existing account in the identity ledger. Run once, right after migration
 * 0010, in the same sitting (until it has run, free accounts that have not signed in or sent a quote
 * since the deploy cannot send quotes). Safe to run again: it only adds what is missing.
 *
 *   npx tsx scripts/identity-backfill.ts
 *
 * Oldest accounts first, so where two existing accounts share an identifier the older one holds it.
 * Nobody is blocked by this: an account that shares an identifier keeps working, it just does not
 * hold that identifier. They are listed (account ids and kinds only) for you to look at.
 * Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, IDENTITY_HASH_SECRET and ADMIN_EMAIL.
 */
import { identifiersOf, type IdentityProfile } from "../lib/identity-rules";
import { admin, adminEmail, code } from "./identity-env";

type Row = IdentityProfile & { id: string; created_at: string; identity_exempt: boolean };

async function allProfiles(): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("profiles")
      .select("id, email, uen, uen_verified, paynow_proxy_type, paynow_proxy_value, business_whatsapp, identity_exempt, created_at")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`list profiles: ${error.message}`);
    out.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < 1000) return out;
  }
}

async function main() {
  const profiles = await allProfiles();
  const tally: Record<string, number> = {};
  const shared: string[] = [];
  let exempt = 0;

  for (const p of profiles) {
    if (adminEmail && p.email?.trim().toLowerCase() === adminEmail) {
      if (!p.identity_exempt) {
        const { error } = await admin.from("profiles").update({ identity_exempt: true }).eq("id", p.id);
        if (error) throw new Error(`mark admin exempt: ${error.message}`);
      }
      exempt++;
      continue;
    }
    for (const id of identifiersOf(p)) {
      const { data, error } = await admin.rpc("link_identity", { p_profile: p.id, p_hash: code(id.kind, id.value), p_kind: id.kind });
      if (error) throw new Error(`link_identity: ${error.message}`);
      tally[`${id.kind} ${data}`] = (tally[`${id.kind} ${data}`] ?? 0) + 1;
      if (data === "taken") shared.push(`${p.id} (${id.kind})`);
    }
  }

  // Check: every free account (not the admin) with an email now has it registered.
  const { data: rows, error } = await admin.from("identity_ledger").select("profile_id").eq("kind", "email").not("profile_id", "is", null);
  if (error) throw new Error(`check: ${error.message}`);
  const withEmail = new Set((rows ?? []).map((r) => r.profile_id as string));
  const missing = profiles.filter((p) => p.email && !(adminEmail && p.email.trim().toLowerCase() === adminEmail) && !withEmail.has(p.id));

  console.log(`Accounts: ${profiles.length} (admin, exempt: ${exempt}).`);
  for (const [k, n] of Object.entries(tally).sort()) console.log(`  ${k}: ${n}`);
  console.log(
    shared.length
      ? `Accounts sharing an identifier with an older account (not blocked; it stays with the older one):\n  ${shared.join("\n  ")}`
      : "No existing accounts share an identifier.",
  );
  console.log(
    missing.length
      ? `NOT DONE: ${missing.length} account(s) still have no registered email (they cannot send free quotes): ${missing.map((p) => p.id).join(", ")}`
      : "Every account's email is registered. Done.",
  );
  process.exit(missing.length ? 1 : 0);
}

main().catch((e) => {
  console.error("Backfill failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
