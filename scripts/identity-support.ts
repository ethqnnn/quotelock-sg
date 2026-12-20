/**
 * Phase 9 support tool, for you to run on your own computer when a genuine contractor is wrongly
 * blocked (for example a phone number they took over, or a new email address). The /admin screen
 * for this can wait until after launch.
 *
 *   npx tsx scripts/identity-support.ts lookup <email | phone | UEN>
 *   npx tsx scripts/identity-support.ts unlink <email | phone | UEN>
 *   npx tsx scripts/identity-support.ts reset  <email | phone | UEN> [--to=N]
 *
 * lookup  shows whether the identifier is in the ledger, whether an account holds it (that account's
 *         email, shown to you only), its free-job count and when it was first and last seen.
 * unlink  frees it: no account holds it any more, so another account can save it. Its count stays.
 * reset   sets its count to N (default 0). If an account holds it, that account's own count and all
 *         its identifiers' counts are set to N too (the database merges them, so one alone would
 *         be raised again).
 * unlink and reset each write an audit row to events (identity_unlinked / identity_reset).
 * Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and IDENTITY_HASH_SECRET.
 */
import type { IdentityKind } from "../lib/identity-hash";
import { normaliseEmail } from "../lib/identity-hash";
import { normalizeSgPhone } from "../lib/phone";
import { normalizeUen } from "../lib/validation";
import { admin, code } from "./identity-env";

function parse(raw: string): { kind: IdentityKind; value: string } | null {
  const v = raw.trim();
  if (v.includes("@")) return { kind: "email", value: normaliseEmail(v) };
  const phone = normalizeSgPhone(v);
  if (phone) return { kind: "phone", value: phone };
  const uen = normalizeUen(v);
  if (uen) return { kind: "uen", value: uen };
  return null;
}

interface LedgerRow {
  identity_hash: string;
  kind: string;
  free_jobs_used: number;
  profile_id: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

async function main() {
  const [cmd, raw, ...rest] = process.argv.slice(2);
  const id = raw ? parse(raw) : null;
  if (!["lookup", "unlink", "reset"].includes(cmd ?? "") || !id) {
    console.error("Usage: npx tsx scripts/identity-support.ts lookup|unlink|reset <email | phone | UEN> [--to=N]");
    process.exit(2);
  }
  const hash = code(id.kind, id.value);
  const { data, error } = await admin.from("identity_ledger").select("*").eq("identity_hash", hash).maybeSingle<LedgerRow>();
  if (error) throw new Error(error.message);
  if (!data) {
    console.log(`Not in the ledger (${id.kind}). Nobody holds it; nothing to do.`);
    return;
  }
  let holderEmail: string | null = null;
  if (data.profile_id) {
    const p = await admin.from("profiles").select("email").eq("id", data.profile_id).maybeSingle<{ email: string | null }>();
    holderEmail = p.data?.email ?? null;
  }
  console.log(
    `${id.kind}: ${data.profile_id ? `held by account ${data.profile_id} (${holderEmail ?? "no email"})` : "not held by any account"}; ` +
      `free jobs used ${data.free_jobs_used}; first seen ${data.first_seen_at}; last seen ${data.last_seen_at}.`,
  );
  if (cmd === "lookup") return;

  if (cmd === "unlink") {
    if (!data.profile_id) return console.log("Already free.");
    const u = await admin.from("identity_ledger").update({ profile_id: null }).eq("identity_hash", hash);
    if (u.error) throw new Error(u.error.message);
    await admin.from("events").insert({ type: "identity_unlinked", user_id: data.profile_id });
    return console.log("Unlinked. Another account can now save it; its count stays. Audit row written.");
  }

  const to = Number((rest.find((a) => a.startsWith("--to=")) ?? "--to=0").slice(5));
  if (!Number.isInteger(to) || to < 0) throw new Error("--to must be a whole number, 0 or more.");
  const r1 = await admin.from("identity_ledger").update({ free_jobs_used: to }).eq("identity_hash", hash);
  if (r1.error) throw new Error(r1.error.message);
  if (data.profile_id) {
    const r2 = await admin.from("identity_ledger").update({ free_jobs_used: to }).eq("profile_id", data.profile_id);
    const r3 = await admin.from("profiles").update({ free_jobs_used: to }).eq("id", data.profile_id);
    if (r2.error || r3.error) throw new Error((r2.error ?? r3.error)!.message);
  }
  await admin.from("events").insert({ type: "identity_reset", user_id: data.profile_id });
  console.log(`Count set to ${to}${data.profile_id ? " for the identifier, its account and the account's other identifiers" : ""}. Audit row written.`);
}

main().catch((e) => {
  console.error("Failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
