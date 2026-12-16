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
 * The share image uses the local Plus Jakarta Sans and Inter files from @fontsource (no network).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { markSvg, type MarkVariant } from "../lib/brand-mark";
// The share image keeps the Phase 1 palette until it is redrawn in the new design (Phase 5); the
// colours are frozen here so lib/tokens.ts can carry only the new palette.
const color = {
  ink: "#0B1B33",
  inkSoft: "#44516A",
  paper: "#F7F5F0",
  surface: "#FFFFFF",
  accentStrong: "#087568",
  accentSoft: "#DDF5F1",
  ok: "#166534",
  okSoft: "#E3F4E8",
} as const;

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

const SHARE_ALT = "SlotLock SG: Quote on WhatsApp. Get the deposit. Lock the slot. PayNow deposits go straight to you.";

async function fontFace(family: string, file: string): Promise<string> {
  const data = (await readFile(join(ROOT, "node_modules", file))).toString("base64");
  return `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${data}) format("woff2");font-weight:100 900;font-display:block}`;
}

async function shareHtml(): Promise<string> {
  const fonts =
    (await fontFace("Plus Jakarta Sans", "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2")) +
    (await fontFace("Inter", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"));
  return `
<style>${fonts}</style>
<style>
  .og{width:1200px;height:630px;box-sizing:border-box;padding:64px 72px;background:${color.paper};color:${color.ink};
      font-family:Inter,sans-serif;display:flex;gap:56px;align-items:center;position:relative;overflow:hidden}
  .og:before{content:"";position:absolute;right:-180px;top:-180px;width:560px;height:560px;border-radius:50%;background:${color.accentSoft}}
  .left{flex:1;position:relative;display:flex;flex-direction:column;height:100%}
  .lockup{display:flex;align-items:center;gap:16px}
  .word{font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:44px;letter-spacing:-0.02em}
  .word small{font-weight:600;font-size:27px;color:${color.inkSoft};margin-left:8px;letter-spacing:0.04em}
  h1{font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:60px;line-height:1.06;letter-spacing:-0.025em;margin:40px 0 0}
  h1 span{color:${color.accentStrong}}
  p{font-size:26px;line-height:1.35;color:${color.inkSoft};margin:22px 0 0;max-width:600px}
  .url{margin-top:auto;padding-top:20px;font-weight:600;font-size:22px;color:${color.accentStrong}}
  .card{position:relative;width:360px;background:${color.surface};border-radius:24px;padding:28px;
        box-shadow:0 2px 4px rgb(11 27 51 / .08),0 24px 48px rgb(11 27 51 / .14);font-size:20px}
  .muted{color:${color.inkSoft};font-size:17px}
  .row{display:flex;justify-content:space-between;margin-top:10px}
  .money{font-variant-numeric:tabular-nums;font-weight:600}
  .chip{margin-top:22px;display:flex;align-items:center;gap:12px;background:${color.okSoft};color:${color.ok};
        border-radius:16px;padding:16px 18px;font-family:"Plus Jakarta Sans",sans-serif;font-weight:800;font-size:24px}
  .tick{width:34px;height:34px;border-radius:50%;background:${color.ok};display:grid;place-items:center}
</style>
<div class="og">
  <div class="left">
    <div class="lockup">${markSvg({ px: 72 })}<div class="word">SlotLock<small>SG</small></div></div>
    <h1>Quote on WhatsApp<br>Get the deposit<br><span>Lock the slot</span></h1>
    <p>PayNow deposits go straight to you. Chase ghosted quotes in one tap. 10 jobs free.</p>
    <div class="url">slotlocksg.com</div>
  </div>
  <div class="card">
    <div class="muted">Mrs Tan · Chemical wash, 3 units</div>
    <div class="row"><span>Sat 10am to 12pm</span><span class="money">S$270.00</span></div>
    <div class="row"><span>Deposit paid</span><span class="money">S$80.00</span></div>
    <div class="chip"><span class="tick"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${color.surface}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>Slot locked</div>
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
