/**
 * Brand system: design tokens stay in sync between CSS and TypeScript, colour pairs meet WCAG AA,
 * and every public page sets a title and description.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { pageMeta, SITE_DESCRIPTION } from "@/lib/seo";
import { color } from "@/lib/tokens";

const ROOT = join(__dirname, "..");

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("design tokens", () => {
  const css = readFileSync(join(ROOT, "app", "tokens.css"), "utf8");
  const cssColors = Object.fromEntries([...css.matchAll(/--color-([a-z-]+):\s*(#[0-9A-Fa-f]{6});/g)].map((m) => [m[1], m[2].toUpperCase()]));

  it("app/tokens.css and lib/tokens.ts define the same colours", () => {
    const ts = Object.fromEntries(Object.entries(color).map(([k, v]) => [kebab(k), v.toUpperCase()]));
    expect(cssColors).toEqual(ts);
  });

  it("text colour pairs meet WCAG AA (4.5:1)", () => {
    const pairs: [string, string][] = [
      [color.ink, color.paper],
      [color.ink, color.surface],
      [color.inkSoft, color.paper],
      [color.inkSoft, color.surface],
      [color.ink, color.accent], // ink text on an accent button
      [color.surface, color.accentStrong], // white text on a strong accent button
      [color.accentStrong, color.paper], // accent links
      [color.accentStrong, color.accentSoft],
      [color.wait, color.waitSoft],
      [color.ok, color.okSoft],
      [color.overdue, color.overdueSoft],
    ];
    for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it("the bright accent is never used for text on light backgrounds", () => {
    expect(contrast(color.accent, color.paper)).toBeLessThan(4.5);
  });
});

describe("page metadata", () => {
  it("pageMeta keeps title, Open Graph and Twitter in agreement", () => {
    const m = pageMeta({ title: "Help", description: "d", path: "/support" });
    expect(m.title).toBe("Help");
    expect(m.openGraph).toMatchObject({ title: "Help | SlotLock SG", description: "d", url: "/support", siteName: "SlotLock SG", locale: "en_SG" });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Help | SlotLock SG" });
    expect(m.alternates).toEqual({ canonical: "/support" });
    expect(m.robots).toBeUndefined();
    expect(pageMeta({ title: "Q", description: "d", noindex: true }).robots).toEqual({ index: false, follow: false });
  });

  it("the site description makes no claim we cannot back", () => {
    expect(SITE_DESCRIPTION).not.toMatch(/first|only|automatic(ally)? chase/i);
  });

  it("every public page sets a title and description through pageMeta", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    // Contractor-only and API areas are behind sign-in and not shared.
    const privateAreas = ["app/app/", "app/admin/", "app/api/", "app/onboarding/", "app/auth/", "app/dev/"];
    const pages = walk(join(ROOT, "app"))
      .map((p) => relative(ROOT, p).replaceAll("\\", "/"))
      .filter((p) => /\/(page|not-found)\.tsx$/.test(p) && !privateAreas.some((a) => p.startsWith(a)));
    expect(pages.length).toBeGreaterThanOrEqual(10);
    const missing = pages.filter((p) => !readFileSync(join(ROOT, p), "utf8").includes("pageMeta("));
    // The quote page's own not-found inherits its title from the page's generateMetadata.
    expect(missing.filter((p) => p !== "app/q/[id]/not-found.tsx")).toEqual([]);
  });
});

describe("mark", () => {
  it("rounded tile for UI and favicons, square for Apple and maskable", async () => {
    const { markSvg } = await import("@/lib/brand-mark");
    expect(markSvg({ variant: "tile" })).toContain('rx="15"');
    expect(markSvg({ variant: "square" })).toContain('rx="0"');
    expect(markSvg({ variant: "maskable" })).toContain('rx="0"');
    expect(markSvg()).toContain(color.accent);
    expect(markSvg()).toContain(color.paper);
  });

  it("the S is centred and fits inside the maskable safe zone", async () => {
    const { GLYPH_OFFSET_Y, MASKABLE_SCALE, markStroke } = await import("@/lib/brand-mark");
    // Extreme points of the two bars' centre lines (see MARK_TOP_BAR / MARK_BOTTOM_BAR), plus half the stroke.
    const points = [
      [47, 17],
      [17, 25.5],
      [47, 42.5],
      [17, 51],
    ];
    const half = markStroke(512) / 2;
    const ys = [17 - half, 51 + half];
    // Optically centred on the 64 grid once the offset is applied.
    expect((ys[0] + ys[1]) / 2 + GLYPH_OFFSET_Y).toBe(32);
    const centreY = 32 - GLYPH_OFFSET_Y;
    const reach = Math.max(...points.map(([x, y]) => Math.hypot(x - 32, y - centreY))) + half;
    expect(reach * MASKABLE_SCALE).toBeLessThanOrEqual(64 * 0.4);
  });
});
