/**
 * Phase 7: proves no secret reaches the browser. Runs after `next build` (npm "postbuild").
 *
 * Scans every file Next serves to the browser (.next/static) for:
 *   1. the actual values of the server-only environment variables, when they are set;
 *   2. the names of those variables (code that reads them should never be in a browser bundle);
 *   3. key patterns: Stripe secret and webhook keys, Supabase secret keys, Resend keys.
 * Prints only file names and which check matched, never a value. Exits 1 on any match.
 */
import nextEnv from "@next/env";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });

export const SERVER_ONLY_VARS = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "RESEND_API_KEY",
  "CRON_SECRET",
  "DATA_GOV_SG_API_KEY",
  "ADMIN_EMAIL",
  "IDENTITY_HASH_SECRET",
];

const PATTERNS = [
  ["Stripe secret key", /\b[sr]k_(live|test)_[A-Za-z0-9]{10,}/],
  ["Stripe webhook secret", /\bwhsec_[A-Za-z0-9]{10,}/],
  ["Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ["Supabase service-role JWT", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*c2VydmljZV9yb2xl[A-Za-z0-9_-]*\./],
  ["Resend key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/],
];

function files(dir) {
  let out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(files(p));
    else if (/\.(js|css|html|json|txt|map)$/.test(name)) out.push(p);
  }
  return out;
}

const root = join(process.cwd(), ".next", "static");
const list = files(root);
const values = SERVER_ONLY_VARS.map((n) => [n, process.env[n]]).filter(([, v]) => v && v.length >= 8);
const problems = [];
for (const f of list) {
  const text = readFileSync(f, "utf8");
  for (const [name, value] of values) if (text.includes(value)) problems.push(`${f}: contains the value of ${name}`);
  for (const name of SERVER_ONLY_VARS) if (text.includes(name)) problems.push(`${f}: mentions ${name}`);
  for (const [label, re] of PATTERNS) if (re.test(text)) problems.push(`${f}: looks like a ${label}`);
}

if (problems.length) {
  console.error(`Secret check FAILED: ${problems.length} problem(s) in browser files.`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`Secret check passed: ${list.length} browser files, ${values.length} secret values compared, no secrets found.`);
