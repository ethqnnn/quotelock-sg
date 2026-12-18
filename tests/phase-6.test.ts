import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AUTH_CONFIRM_LINK,
  AUTH_TEMPLATES,
  buildAuthTemplate,
  buildDigestEmail,
  buildPaymentClaimEmail,
  buildPaymentFailedEmail,
  buildWelcomeEmail,
  type RenderedEmail,
} from "@/lib/email-templates";
import { nextFromEmailLink, safeNext } from "@/lib/safe-next";
import { color } from "@/lib/tokens";

const SITE = "https://slotlocksg.com";
const NOW = new Date("2026-12-18T01:00:00Z");
const dq = (id: string, status: "pending" | "unpaid_balance", name = "Mrs Tan", job = "3 × Chemical wash") => ({
  id,
  customer_name: name,
  service_scope: job,
  total_cents: 24000,
  deposit_cents: 7200,
  status,
  sent_at: new Date(NOW.getTime() - 3 * 86_400_000).toISOString(),
  chase_count: 1,
});

const all: Record<string, RenderedEmail> = {
  welcome: buildWelcomeEmail({ siteUrl: SITE }),
  claimDeposit: buildPaymentClaimEmail({ companyName: "Apex", customerName: "Mr Rajan", amountCents: 1800, invoiceNumber: "INV-00007", kind: "deposit", siteUrl: SITE }),
  claimBalance: buildPaymentClaimEmail({ companyName: "Apex", customerName: "Mr Chua", amountCents: 98000, invoiceNumber: null, kind: "balance", siteUrl: SITE }),
  digest: buildDigestEmail({ companyName: "Apex", quotes: [dq("a1", "pending"), dq("b1", "unpaid_balance", "Mr Chua", "Installation")], siteUrl: SITE, now: NOW })!,
  failed: buildPaymentFailedEmail({ siteUrl: SITE, amountCents: 3900 }),
};

const OLD_HEX = ["#1d5fd6", "#0f172a", "#64748b", "#334155", "#f1f5f9", "#e2e8f0", "#f6f7f9", "#25D366", "#073e1f"];
const primaryButtons = (html: string) => (html.match(new RegExp(`background:${color.pine}" bgcolor`, "g")) ?? []).length;

describe("Phase 6: contractor emails", () => {
  for (const [name, e] of Object.entries(all)) {
    it(`${name}: layout, preview text, one main button, plain text, new palette`, () => {
      expect(e.html).toMatch(/^<!doctype html>/);
      expect(e.html).toContain('<meta name="color-scheme" content="light dark">');
      expect(e.html).toMatch(/<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">[^<]{10,}/);
      expect(e.html).toContain(`${SITE}/icons/icon-192.png`);
      expect(primaryButtons(e.html)).toBe(1);
      expect(e.html).toContain("max-width:600px");
      expect(e.html).toContain("support@slotlocksg.com");
      expect(e.text.length).toBeGreaterThan(40);
      expect(e.text).not.toMatch(/<[a-z]/i);
      for (const hex of OLD_HEX) expect(e.html.toLowerCase()).not.toContain(hex.toLowerCase());
      expect(`${e.subject}\n${e.html}\n${e.text}`).not.toContain(" · ");
      expect(e.subject.length).toBeLessThan(80);
    });
  }

  it("escapes names, job text and company in HTML", () => {
    const e = buildDigestEmail({ companyName: "<b>Apex</b>", quotes: [dq("a1", "pending", "<img src=x onerror=alert(1)>", "<script>x</script>")], siteUrl: SITE, now: NOW })!;
    expect(e.html).not.toContain("<script>");
    expect(e.html).not.toContain("<img src=x");
    expect(e.html).not.toContain("<b>Apex</b>");
    expect(e.html).toContain("&lt;script&gt;");
    const c = buildPaymentClaimEmail({ companyName: "A&B", customerName: '"><svg onload=1>', amountCents: 100, invoiceNumber: null, kind: "deposit", siteUrl: SITE });
    expect(c.html).not.toContain("<svg");
  });

  it("links only to routes that exist", () => {
    const hrefs = Object.values(all).flatMap((e) => [...e.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")));
    for (const h of hrefs) {
      if (h.startsWith("mailto:")) continue;
      const u = new URL(h);
      expect(u.origin).toBe(SITE);
      expect(u.pathname).toMatch(/^\/app(\/settings|\/chase\/[a-z0-9]+)?$/);
    }
    expect(all.digest.text).toContain(`${SITE}/app/chase/b1?kind=balance`);
  });

  it("payment failed promises only what the app does", () => {
    const t = all.failed.text;
    expect(t).toContain("for 7 days");
    expect(t).toContain("if you've used your 10 free jobs, new quotes pause");
    expect(t).toContain("existing jobs and your customers' pages keep working");
    expect(t).toContain("S$39");
  });

  it("the welcome and payment-failed sends use one key each, so repeats send nothing", () => {
    const src = readFileSync("lib/db/account-emails.ts", "utf8");
    expect(src).toContain("idempotencyKey: `welcome-${userId}`");
    expect(src).toContain("idempotencyKey: `payfail-${invoiceId}`");
    const hook = readFileSync("app/api/stripe/webhook/route.ts", "utf8");
    expect(hook).toMatch(/attempt_count \?\? 1\) <= 1/);
  });
});

describe("Phase 6: Supabase sign-in templates", () => {
  it("the files in supabase/email-templates match the app's layout", () => {
    for (const kind of Object.keys(AUTH_TEMPLATES) as (keyof typeof AUTH_TEMPLATES)[]) {
      expect(readFileSync(`supabase/email-templates/${kind}.html`, "utf8")).toBe(buildAuthTemplate(kind) + "\n");
    }
  });

  it("use the token_hash link with redirect_to, one button, and no ConfirmationURL", () => {
    for (const kind of Object.keys(AUTH_TEMPLATES) as (keyof typeof AUTH_TEMPLATES)[]) {
      const html = buildAuthTemplate(kind);
      expect(html).toContain(AUTH_CONFIRM_LINK.replace(/&/g, "&amp;"));
      expect(html).not.toContain("ConfirmationURL");
      expect(primaryButtons(html)).toBe(1);
      expect(html).toContain("expires in 1 hour");
    }
  });

  it("follows the page to return to from a real link", () => {
    // What Supabase renders: RedirectTo is the emailRedirectTo set by the sign-in form.
    const redirectTo = `${SITE}/auth/confirm?next=${encodeURIComponent("/app/quotes?x=1")}`;
    const link = AUTH_CONFIRM_LINK.replace("{{ .SiteURL }}", SITE).replace("{{ .TokenHash }}", "abc").replace("{{ .RedirectTo }}", encodeURIComponent(redirectTo));
    expect(nextFromEmailLink(new URL(link).searchParams)).toBe("/app/quotes?x=1");
    // Unescaped by the template engine: still read correctly.
    const raw = new URL(AUTH_CONFIRM_LINK.replace("{{ .SiteURL }}", SITE).replace("{{ .TokenHash }}", "abc").replace("{{ .RedirectTo }}", redirectTo));
    expect(nextFromEmailLink(raw.searchParams)).toBe("/app/quotes?x=1");
    // Supabase fell back to the bare Site URL: Home of the app.
    expect(nextFromEmailLink(new URLSearchParams({ token_hash: "a", type: "email", redirect_to: SITE }))).toBe("/app");
  });

  it("never follows another site", () => {
    const evil = ["//evil.com", "/\\evil.com", "https://evil.com", "https://evil.com/app", "\\\\evil.com", "javascript:alert(1)"];
    for (const e of evil) {
      expect(safeNext(e)).toBe("/app");
      expect(nextFromEmailLink(new URLSearchParams({ next: e }))).toBe("/app");
      expect(nextFromEmailLink(new URLSearchParams({ redirect_to: `${SITE}/auth/confirm?next=${encodeURIComponent(e)}` }))).toBe("/app");
      expect(nextFromEmailLink(new URLSearchParams({ redirect_to: e }))).toBe("/app");
    }
    // A redirect_to on another site is never followed itself; only a safe path inside it is used.
    expect(nextFromEmailLink(new URLSearchParams({ redirect_to: "https://evil.com/auth/confirm?next=/app/settings" }))).toBe("/app/settings");
  });

  it("the confirm route uses the shared guard", () => {
    const route = readFileSync("app/auth/confirm/route.ts", "utf8");
    expect(route).toContain("nextFromEmailLink(searchParams)");
    expect(route).not.toMatch(/startsWith\("\/\/"\)/);
  });
});
