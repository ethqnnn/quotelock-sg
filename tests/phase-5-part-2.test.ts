import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/components/i18n/provider";
import { LandingBody } from "@/components/landing/landing-screen";
import { HOLD_MS } from "@/lib/customer-slot";
import { dict, serviceName } from "@/lib/i18n";
import { LANGS, type Lang } from "@/lib/i18n/langs";
import { bigBoard, DEMO, heroMessage, miniBoard, payLine, tanCell } from "@/lib/landing";
import { formatMoney } from "@/lib/money";
import { FREE_JOB_LIMIT } from "@/lib/pipeline";
import { jobText } from "@/lib/presets";
import { SITE_DESCRIPTION, SITE_TAGLINE } from "@/lib/seo";
import { quoteMessage } from "@/lib/whatsapp";

const read = (p: string) => readFileSync(p, "utf8");
const render = (lang: Lang) => renderToStaticMarkup(createElement(I18nProvider, { initial: lang } as never, createElement(LandingBody)));
const unescape = (h: string) => h.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("Phase 5 part 2: landing page", () => {
  for (const lang of LANGS) {
    const html = unescape(render(lang));
    const t = dict(lang);

    it(`${lang}: uses the app's own button and tab names`, () => {
      expect(html).toContain(t.item.lockSlot);
      expect(html).toContain(t.item.notReceived);
      expect(html).toContain(t.home.needsYou);
      for (const w of [t.board.locked, t.board.held, t.board.open]) expect(html).toContain(w);
    });

    it(`${lang}: links go to the right places`, () => {
      expect(html.match(/href="\/login"/g)?.length).toBe(4); // Sign in, Start free, two "Start free: 10 jobs"
      expect(html.match(/href="\/try"/g)?.length).toBe(2);
      for (const h of ['href="/support"', 'href="/terms"', 'href="/privacy"', 'href="mailto:support@slotlocksg.com"']) expect(html).toContain(h);
      expect(html.includes(t.login.englishNote)).toBe(lang !== "en");
    });

    it(`${lang}: one main button per screenful, the hero demo, and no network fonts`, () => {
      expect(html.match(/btn-primary/g)?.length).toBe(2); // hero and the closing call, far apart
      expect(html).toContain(t.landing.demoLabel);
      expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
      expect(html).not.toContain(" · ");
    });

    it(`${lang}: the founder code and plan claims are the decided wording`, () => {
      expect(t.landing.founder).toContain("S$29");
      expect(html).not.toMatch(/for life|seumur hidup|终身|வாழ்நாள்/);
      expect(t.landing.p2v).toContain("S$39");
      expect(t.landing.p3v).toContain("S$390");
      expect(t.landing.cta1).toContain(String(FREE_JOB_LIMIT));
      expect(t.landing.r1a).toContain(String(HOLD_MS / 3_600_000));
    });

    it(`${lang}: the demo message and pay line are the app's own`, () => {
      const m = heroMessage(lang);
      expect(`${m.text}\n${m.link}`).toBe(
        quoteMessage(
          { customerName: "Mrs Tan", companyName: "Apex Aircon", job: jobText(serviceName("Chemical wash", lang), 2, lang), slot: m.text.split("\n")[2].replace(/^[^:：]+[:：]\s*/, ""), totalCents: 16000, depositCents: 4800, link: DEMO.link },
          lang,
        ),
      );
      expect(m.text).toContain(serviceName("Chemical wash", lang));
      expect(payLine(lang)).toContain(formatMoney(DEMO.depositCents));
      expect(payLine(lang)).toMatch(/[.。]$/);
      expect(html).toContain(payLine(lang));
    });
  }

  it("prices match the upgrade page and the Terms", () => {
    const upgrade = read("app/app/upgrade/page.tsx");
    expect(upgrade).toContain("S$39<");
    expect(upgrade).toContain("S$390<");
    expect(read("app/terms/page.tsx")).toContain("Founder pricing (S$29/month) applies for as long as that subscription stays active");
  });

  it("the demo walks held, says paid, locked", () => {
    expect([0, 1, 2].map((s) => tanCell(s as 0 | 1 | 2, "en").state)).toEqual(["held", "claim", "locked"]);
    expect(miniBoard("en", 2).rows[1].cells[1]).toEqual({ name: "Mrs Tan, S$48 paid", state: "locked" });
    const big = bigBoard("ta");
    expect(big.rows).toHaveLength(3);
    expect(big.days).toHaveLength(5);
    expect(big.rows[0].name).toBe("காலை");
  });

  it("the hero demo makes no network calls and fades only when motion is allowed", () => {
    const src = read("components/landing/hero-demo.tsx") + read("components/landing/board-cell.tsx");
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|navigator\.|use server/);
    expect(src).toContain("motion-safe:transition-colors");
    expect(src).not.toMatch(/(?<!motion-safe:)transition-colors/);
  });

  it("search and share previews use the new headline", () => {
    expect(SITE_TAGLINE).toBe(dict("en").landing.h1);
    expect(SITE_DESCRIPTION.startsWith(dict("en").landing.sub)).toBe(true);
    for (const f of ["app/opengraph-image.alt.txt", "app/twitter-image.alt.txt"]) expect(read(f)).toContain(SITE_TAGLINE);
    for (const f of ["app/opengraph-image.png", "app/twitter-image.png"]) {
      const png = readFileSync(f);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    }
  });
});

describe("Phase 5 part 2: the old button name is gone", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|md|mjs|txt)$/.test(n) ? [p] : [];
    });
  it("no \"I have PayNow'd\" in the app, its docs or scripts", () => {
    for (const f of [...files("app"), ...files("components"), ...files("lib"), ...files("scripts"), "README.md", "docs/LAUNCH-READINESS.md"]) {
      expect(read(f).replace(/&apos;/g, "'"), f).not.toMatch(/paynow'd|paynow’d/i);
    }
  });
});
