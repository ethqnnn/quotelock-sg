#!/usr/bin/env node
/**
 * Visual self-review: screenshots pages of a running build at 360px, 390px and 1280px.
 *
 *   npm run build && npm start               # terminal 1
 *   node scripts/screenshots.mjs [--out DIR] [--base URL] /path /other-path ...
 *
 * Writes <out>/<slug>-<width>.png (full page). Default out: ./screenshots (git-ignored).
 * Fails if any page is not 200 or scrolls sideways (horizontal overflow) at any width.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
let out = "screenshots";
let base = "http://localhost:3000";
const paths = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--out") out = args[++i];
  else if (args[i] === "--base") base = args[++i];
  else paths.push(args[i]);
}
if (!paths.length) paths.push("/");

const WIDTHS = [360, 390, 1280];
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const problems = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 780 : 900 },
    deviceScaleFactor: width < 600 ? 2 : 1,
    isMobile: width < 600,
    hasTouch: width < 600,
  });
  const page = await context.newPage();
  for (const path of paths) {
    const res = await page.goto(base + path, { waitUntil: "networkidle" });
    const status = res?.status() ?? 0;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const slug = path.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
    const file = join(out, `${slug}-${width}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const flags = [status !== 200 ? `status ${status}` : "", overflow > 0 ? `overflows by ${overflow}px` : ""].filter(Boolean);
    if (flags.length) problems.push(`${path} @${width}: ${flags.join(", ")}`);
    console.log(`${flags.length ? "!!" : "ok"} ${path} @${width} -> ${file}${flags.length ? `  (${flags.join(", ")})` : ""}`);
  }
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
