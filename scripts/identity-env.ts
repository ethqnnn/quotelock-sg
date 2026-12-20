/**
 * Shared set-up for the identity scripts (identity-backfill.ts, identity-support.ts): reads .env.local
 * without printing anything, and gives a service-role client and the code function.
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { identityHash, type IdentityKind } from "../lib/identity-hash";

for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} is not set (in .env.local or the environment).`);
    process.exit(2);
  }
  return v;
}

export const admin = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const secret = need("IDENTITY_HASH_SECRET");
export const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();

export function code(kind: IdentityKind, value: string): string {
  return identityHash(kind, value, secret);
}
