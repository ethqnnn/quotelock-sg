import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mapStripeStatus } from "@/lib/billing";
import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY, SECURITY_HEADERS } from "@/lib/security-headers";

const read = (p: string) => readFileSync(p, "utf8");
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) return [];
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
const APP_FILES = ["app", "components", "lib"].flatMap(sourceFiles);

describe("Phase 7: security headers", () => {
  const header = (k: string) => SECURITY_HEADERS.find((h) => h.key === k)?.value;

  it("are sent on every path", () => {
    const config = read("next.config.ts");
    expect(config).toMatch(/source: "\/:path\*",\s*headers: SECURITY_HEADERS/);
  });

  it("keep the earlier headers and add HSTS, Permissions-Policy and CSP", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Strict-Transport-Security")).toBe("max-age=63072000");
    expect(header("Permissions-Policy")).toBe(PERMISSIONS_POLICY);
    expect(header("Content-Security-Policy")).toBe(CONTENT_SECURITY_POLICY);
  });

  it("the CSP blocks framing, plugins and <base>, and lets forms reach only us and Stripe", () => {
    const d = Object.fromEntries(CONTENT_SECURITY_POLICY.split("; ").map((x) => [x.split(" ")[0], x.split(" ").slice(1)]));
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["form-action"]).toEqual(["'self'", "https://checkout.stripe.com", "https://billing.stripe.com"]);
    expect(d["upgrade-insecure-requests"]).toEqual([]);
    // Basic on purpose: no script/style/img/connect limits until the nonce work (can wait).
    for (const k of ["default-src", "script-src", "style-src", "img-src", "connect-src"]) expect(d[k]).toBeUndefined();
  });

  it("the Permissions-Policy turns off camera, microphone and location, not file uploads", () => {
    for (const f of ["camera=()", "microphone=()", "geolocation=()"]) expect(PERMISSIONS_POLICY).toContain(f);
    // The screenshot upload is a plain file picker, which no permission governs.
    expect(read("components/customer/proof-upload.tsx")).not.toMatch(/getUserMedia|capture=/);
  });
});

describe("Phase 7: no secret reaches the browser", () => {
  it("server-only values live in a server-only file", () => {
    expect(read("lib/server-env.ts")).toMatch(/^import "server-only";/);
    const pub = read("lib/env.ts");
    for (const name of ["SERVICE_ROLE", "STRIPE_SECRET", "WEBHOOK_SECRET", "RESEND_API_KEY", "CRON_SECRET", "DATA_GOV", "ADMIN_EMAIL"]) {
      expect(pub).not.toContain(name);
    }
  });

  it("the only process.env values read outside server-only files are NEXT_PUBLIC ones or harmless switches", () => {
    const allowed = new Set(["NODE_ENV", "ENABLE_DEV_PAGES", "NEXT_RUNTIME", "VERCEL_ENV"]);
    for (const f of APP_FILES) {
      const src = read(f);
      if (src.startsWith('import "server-only"')) continue;
      for (const m of src.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        const name = m[1];
        const ok = name.startsWith("NEXT_PUBLIC_") || allowed.has(name) || f.startsWith("app/api/") || /route\.ts$/.test(f) || f === "lib/cron-auth.ts";
        expect(ok, `${f} reads ${name}`).toBe(true);
      }
    }
  });

  it("no browser file imports server code", () => {
    const client = APP_FILES.filter((f) => /^["']use client["']/.test(read(f).trimStart()));
    expect(client.length).toBeGreaterThan(10);
    for (const f of client) {
      expect(read(f), f).not.toMatch(/from "(@\/lib\/(server-env|db\/[^"]+|stripe|email)|\.\/(server-env|stripe|email))"/);
    }
  });

  it("every build scans the browser files for secrets", () => {
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.scripts.postbuild).toBe("node scripts/check-client-bundle.mjs");
    const script = read("scripts/check-client-bundle.mjs");
    for (const name of ["SUPABASE_SERVICE_ROLE_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY", "CRON_SECRET"]) {
      expect(script).toContain(`"${name}"`);
    }
    // It reports names only, never values.
    expect(script).not.toMatch(/console\.(log|error)\([^)]*value\b/);
  });
});

describe("Phase 7: UEN checks are limited per account", () => {
  it("verifyAndStoreUen stops after 10 lookups an hour and never blocks saving", () => {
    const src = read("lib/db/uen.ts");
    expect(src).toContain("export const UEN_CHECKS_PER_HOUR = 10;");
    expect(src).toContain("rateLimitKey(`uen-check:${userId}`, UEN_CHECKS_PER_HOUR, 3600)");
    expect(src).toContain('return { status: "unknown", reason: "rate_limited" }');
  });
});

describe("Phase 7: the billing sync never leaves past_due without a date", () => {
  // The database trigger only lifts the free limit for past_due while past_due_since is under
  // 7 days old. A past_due row with no date would slip through it, so the app must never write one.
  const now = new Date("2026-12-18T00:00:00Z");
  it("sets the date when an account first goes past due, and keeps it after", () => {
    for (const s of ["past_due", "unpaid"]) {
      expect(mapStripeStatus(s, null, now)).toEqual({ subscription_status: "past_due", past_due_since: now.toISOString() });
      expect(mapStripeStatus(s, "2026-12-10T00:00:00.000Z", now).past_due_since).toBe("2026-12-10T00:00:00.000Z");
    }
  });
  it("clears it for every other status", () => {
    for (const s of ["active", "trialing", "canceled", "incomplete_expired", "paused", "incomplete", null]) {
      expect(mapStripeStatus(s, "2026-12-10T00:00:00.000Z", now).past_due_since).toBeNull();
    }
  });
});
