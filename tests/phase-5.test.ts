import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dict, serverText } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";
import { safeNext } from "@/lib/safe-next";

const LANGS: Lang[] = ["en", "zh", "ms", "ta"];

describe("Phase 5 part 1: pages off the old palette", () => {
  const FILES = [
    "app/login/page.tsx",
    "app/login/login-form.tsx",
    "app/login/login-screen.tsx",
    "app/support/page.tsx",
    "components/ui/legal-page.tsx",
    "app/terms/page.tsx",
    "app/privacy/page.tsx",
    "app/error.tsx",
    "app/not-found.tsx",
    "app/global-error.tsx",
    "components/ui/status-screen.tsx",
    "components/invoice/invoice-document.tsx",
  ];
  // Old class names (DESIGN-SPEC section 9) and the rules broken in Phase 4 (capitals, badges).
  const OLD = /\b(?:slate|amber|green|red|blue|gray)-\d{2,3}\b|className="[^"]*\b(?:card|btn-outline|btn-dark|btn-pay|btn-wa|font-extrabold|font-semibold|uppercase|ink-soft|bg-paper|text-paper|text-accent|bg-accent|text-wait|text-ok|text-overdue|brand-\w+|pay-\d+)\b/;
  for (const f of FILES) {
    it(`${f} uses only the new tokens`, () => {
      const src = readFileSync(f, "utf8");
      expect(src.match(OLD)?.[0] ?? null).toBeNull();
      expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    });
  }
});

describe("Phase 5 part 1: sign-in", () => {
  it("only follows paths on this site after sign-in", () => {
    expect(safeNext("/app/quotes")).toBe("/app/quotes");
    expect(safeNext("/app?x=1")).toBe("/app?x=1");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "evil", "", null, undefined, 42]) {
      expect(safeNext(bad)).toBe("/app");
    }
  });

  it("has the login and error texts in all four languages", () => {
    for (const l of LANGS) {
      const t = dict(l);
      for (const v of Object.values(t.login)) expect(typeof v === "function" ? v("a@b.sg") : v).toBeTruthy();
      for (const v of Object.values(t.errors)) expect(v).toBeTruthy();
      expect(t.login.sentBody("a@b.sg")).toContain("a@b.sg");
    }
  });

  it("translates the sign-in server messages", () => {
    const msgs = [
      "Enter a valid email address.",
      "Too many attempts. Please wait 10 minutes and try again.",
      "We could not send the link. Please try again in a minute.",
    ];
    for (const l of ["zh", "ms", "ta"] as Lang[]) {
      for (const m of msgs) expect(serverText(dict(l), m)).not.toBe(m);
    }
    for (const m of msgs) expect(serverText(dict("en"), m)).toBe(m);
  });
});

describe("Phase 5 part 1: support copy matches the app", () => {
  const src = readFileSync("app/support/page.tsx", "utf8");
  it("uses today's button names, not the old ones", () => {
    for (const old of ["I Have PayNow", "Awaiting Confirmation", "Ghosted Quotes", "Copy PayNow ID", "Mark Fully Paid", "Unpaid Balances"]) {
      expect(src).not.toContain(old);
    }
    const en = dict("en");
    for (const label of [en.item.lockSlot, en.item.notReceived, en.item.paidInFull, en.groups.action, en.customer.saveQr, en.item.paidAnotherWay]) {
      expect(src.replace(/&apos;/g, "'")).toContain(label.replace(/'/g, "'"));
    }
  });
  it("does not name specific banks", () => {
    expect(src).not.toMatch(/\b(DBS|POSB|OCBC|UOB|Citibank|HSBC|Standard Chartered|Maybank|GXS|Trust Bank)\b/);
  });
});

describe("Type fix: figures and spacing", () => {
  it("figures are proportional by default; tabular only where numbers line up", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).not.toMatch(/^\s*font-variant-numeric:\s*tabular-nums/m);
    for (const f of ["components/invoice/invoice-document.tsx", "components/app/slot-board.tsx", "components/app/money-view.tsx", "components/app/home-view.tsx", "components/customer/customer-quote-view.tsx"]) {
      expect(readFileSync(f, "utf8")).toContain("tabular-nums");
    }
  });

  it("no positive letter-spacing on text (the logo's SG aside)", () => {
    for (const f of ["components/customer/paynow-qr.tsx", "app/login/login-screen.tsx", "app/login/login-form.tsx", "app/support/page.tsx", "components/ui/status-screen.tsx", "components/invoice/invoice-document.tsx"]) {
      expect(readFileSync(f, "utf8")).not.toMatch(/tracking-(wide|wider|widest|\[0\.\d+em\])/);
    }
  });

  it("shows the English-only note only when the page is not in English", () => {
    const src = readFileSync("app/login/login-screen.tsx", "utf8");
    expect(src).toMatch(/lang !== "en" && <p[^>]*>\{l\.englishNote\}/);
  });
});
