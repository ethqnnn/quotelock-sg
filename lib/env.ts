/**
 * Environment access. Public values are inlined at build time; server values are read lazily so
 * the build succeeds without secrets and a missing key fails loudly at the call site instead.
 */

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example and README.md.`);
  return value;
}

export const publicEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  /** Canonical site URL with no trailing slash, e.g. https://slotlocksg.com */
  siteUrl: () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, ""),
};

// Server-only values (secrets) live in lib/server-env.ts, which the build refuses to bundle for the browser.
