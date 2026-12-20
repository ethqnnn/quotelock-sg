/**
 * Generates every brand asset from lib/brand-mark.ts and lib/tokens.ts, so the icons can never
 * drift from the mark used in the UI. The outputs are committed; re-run after changing the mark:
 *
 *   npx tsx scripts/generate-brand-assets.ts
 *
 * Writes:
 *   app/icon.svg                     browser tab (modern browsers)
 *   app/favicon.ico                  16, 32, 48 px (older browsers, Windows)
 *   app/apple-icon.png               180 px, square (iOS rounds the corners)
 *   public/icons/icon-192.png        PWA icon, rounded tile
 *   public/icons/icon-512.png        PWA icon, rounded tile
 *   public/icons/icon-maskable-512.png  Android adaptive icon (S inside the safe zone)
 *   app/opengraph-image.png (+ .alt.txt), app/twitter-image.png (+ .alt.txt)  1200x630 share image
 *
 * The share image matches the landing page (Phase 5 Part 2): its headline and the held-to-locked slot
 * board, in the app's palette (lib/tokens.ts) and Atkinson Hyperlegible Next from @fontsource (no network).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { markSvg, type MarkVariant } from "../lib/brand-mark";
import { SITE_TAGLINE } from "../lib/seo";
import { color } from "../lib/tokens";

const ROOT = join(__dirname, "..");

async function renderPng(page: Page, html: string, width: number, height: number, transparent: boolean): Promise<Buffer> {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent}svg{display:block}</style></head><body>${html}</body></html>`, {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ type: "png", omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
}

function icon(page: Page, px: number, variant: MarkVariant): Promise<Buffer> {
  return renderPng(page, markSvg({ px, variant }), px, px, variant === "tile");
}

/** ICO container holding PNG images (supported by every current browser and Windows). */
function ico(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2); // palette
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); // colour planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const SHARE_ALT = `SlotLock SG: ${SITE_TAGLINE} Mrs Tan's Friday slot goes from held, waiting for deposit, to locked, deposit paid.`;

async function fontFace(family: string, file: string): Promise<string> {
  const data = (await readFile(join(ROOT, "node_modules", file))).toString("base64");
  return `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${data}) format("woff2");font-weight:100 900;font-display:block}`;
}

async function shareHtml(): Promise<string> {
  const fonts = await fontFace("Atkinson", "@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2");
  const held = `repeating-linear-gradient(135deg, ${color.heldDark} 0 7px, ${color.heldLight} 7px 14px)`;
  const cell = (name: string, kind: "locked" | "held" | "open") =>
    `<span class="cell ${kind}">${name}</span>`;
  const tick = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${color.lockInk}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>`;
  return `
<style>${fonts}</style>
<style>
  .og{width:1200px;height:630px;box-sizing:border-box;padding:60px 64px;background:${color.surface};color:${color.ink};
      font-family:Atkinson,sans-serif;font-variant-numeric:proportional-nums;display:flex;gap:52px;align-items:center;border-bottom:14px solid ${color.pine}}
  .left{flex:1;display:flex;flex-direction:column;min-width:0;align-self:stretch}
  .lockup{display:flex;align-items:center;gap:14px}
  .word{font-weight:700;font-size:38px;letter-spacing:-0.01em}
  .word small{font-size:24px;color:${color.sub};margin-left:6px;font-weight:700}
  h1{font-weight:700;font-size:58px;line-height:1.08;letter-spacing:-0.03em;margin:44px 0 0}
  p{font-size:25px;line-height:1.4;color:${color.sub};margin:24px 0 0}
  .url{margin-top:auto;font-weight:700;font-size:24px;color:${color.pine}}
  .panel{flex:0 0 480px;background:${color.mist};border-radius:20px;padding:28px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px}
  .label{font-weight:700;font-size:22px}
  .grid{display:grid;grid-template-columns:78px repeat(3,minmax(0,1fr));gap:8px;font-size:18px}
  .head{font-weight:700}
  .range{color:${color.sub};display:flex;align-items:center;font-size:16px;line-height:1.25}
  .cell{min-height:76px;border-radius:10px;font-weight:700;padding:6px 9px;box-sizing:border-box;display:flex;align-items:center;line-height:1.2}
  .locked{background:${color.lock};color:${color.lockInk}}
  .held{background:${held};color:${color.heldInk}}
  .open{background:${color.surface};box-shadow:inset 0 0 0 1px ${color.line}}
  .flow{display:flex;align-items:center;gap:10px;margin-top:8px}
  .chip{flex:1;border-radius:12px;padding:14px 14px;font-weight:700;font-size:19px;line-height:1.25;display:flex;align-items:center;gap:8px}
  .arrow{font-size:28px;color:${color.sub};font-weight:700}
</style>
<div class="og">
  <div class="left">
    <div class="lockup">${markSvg({ px: 60 })}<div class="word">SlotLock<small>SG</small></div></div>
    <h1>${SITE_TAGLINE}</h1>
    <p>PayNow deposits go straight to you. 10 jobs free.</p>
    <div class="url">slotlocksg.com</div>
  </div>
  <div class="panel">
    <div class="label">Your week</div>
    <div class="grid">
      <span></span><span class="head">Thu 17</span><span class="head">Fri 18</span><span class="head">Sat 19</span>
      <span class="range">9am –<br>12pm</span>${cell("Mr Lim", "locked")}${cell("", "open")}${cell("Mdm Lee", "locked")}
      <span class="range">12pm –<br>3pm</span>${cell("Ravi", "locked")}${cell("Mrs Tan, S$48 paid", "locked")}${cell("", "open")}
    </div>
    <div class="flow">
      <span class="chip held">Mrs Tan, held</span>
      <span class="arrow">→</span>
      <span class="chip locked">${tick}Locked</span>
    </div>
  </div>
</div>`;
}

async function main() {
  await mkdir(join(ROOT, "public", "icons"), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  const out: [string, Buffer | string][] = [];
  out.push(["app/icon.svg", markSvg({ px: 32 }) + "\n"]);
  // One page renders everything, so sizes are rendered one at a time.
  const favicons: { size: number; png: Buffer }[] = [];
  for (const size of [16, 32, 48]) favicons.push({ size, png: await icon(page, size, "tile") });
  out.push(["app/favicon.ico", ico(favicons)]);
  out.push(["app/apple-icon.png", await icon(page, 180, "square")]);
  out.push(["public/icons/icon-192.png", await icon(page, 192, "tile")]);
  out.push(["public/icons/icon-512.png", await icon(page, 512, "tile")]);
  out.push(["public/icons/icon-maskable-512.png", await icon(page, 512, "maskable")]);

  const share = await renderPng(page, await shareHtml(), 1200, 630, false);
  out.push(["app/opengraph-image.png", share], ["app/twitter-image.png", share]);
  out.push(["app/opengraph-image.alt.txt", SHARE_ALT], ["app/twitter-image.alt.txt", SHARE_ALT]);

  await browser.close();
  for (const [file, data] of out) {
    await writeFile(join(ROOT, file), data);
    console.log(`wrote ${file}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
