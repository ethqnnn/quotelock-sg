"use client";

import { Check, Download, Share2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useT } from "@/components/i18n/provider";
import { canvasToBlob, fontSpec, fontStack, loadFontsFor, missingGlyphs, savePicture, sharePicture, wrapText } from "@/lib/canvas-image";
import { color } from "@/lib/tokens";
import { BRAND_NAME } from "@/lib/brand";

export interface CardRow {
  label: string;
  value: string;
  strong?: boolean;
}

export interface CardContent {
  title: string;
  company: string;
  registered: string | null;
  rows: CardRow[];
  keep: string;
  /** The same note for the picture, which is not a page ("Show this card…"). */
  keepImage: string;
  invoice: string | null;
}

/**
 * The warranty card (Phase 4): the certificate on the paid page, and the same card as a picture the
 * customer can save or share. The picture is drawn on the phone, in the language being read, after the
 * Chinese / Tamil fonts for its exact characters have loaded. If any character would still draw as a
 * missing-glyph box, no picture is made: the customer is asked to take a screenshot instead.
 */
export function WarrantyCard({ card, pageUrl }: { card: CardContent; pageUrl?: string }) {
  const c = useT().customer;
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);

  async function make(): Promise<Blob | null> {
    const res = await drawCard(card);
    setMissing(res.missing.join(""));
    if (!res.blob) {
      setNote(c.cardFailed);
      return null;
    }
    return res.blob;
  }

  const filename = `Warranty-${card.invoice ?? "card"}.png`;

  async function onSave() {
    if (busy) return;
    setBusy("save");
    setNote(null);
    try {
      const blob = await make();
      if (blob && (await savePicture(blob, filename)) !== "cancelled") setNote(c.cardSaved);
    } catch {
      setNote(c.cardFailed);
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    if (busy) return;
    setBusy("share");
    setNote(null);
    try {
      const blob = await make();
      if (!blob) return;
      const res = await sharePicture(blob, filename, `${card.title}: ${card.company}`, pageUrl ?? window.location.href);
      if (res === "copied") setNote(c.linkCopied);
    } catch {
      setNote(c.cardFailed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="warranty-card" data-missing-glyphs={missing ?? undefined}>
      <section className="flex overflow-hidden rounded-panel bg-surface shadow-[0_1px_2px_rgba(23,35,33,0.06),0_8px_24px_rgba(23,35,33,0.08)] ring-1 ring-line ring-inset" aria-labelledby="cert-title">
        <span aria-hidden className="w-3 shrink-0 bg-lock" />
        <div className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4">
          <h2 id="cert-title" className="flex items-center gap-2 text-section font-bold">
            <ShieldCheck size={22} className="shrink-0 text-pine" aria-hidden />
            {card.title}
          </h2>
          <dl className="flex flex-col gap-1.5 text-base">
            {card.rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-4">
                <dt>{r.label}</dt>
                <dd className={`text-right ${r.strong ? "font-bold" : ""}`}>{r.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-secondary text-sub">{card.keep}</p>
        </div>
      </section>
      <div className="flex flex-col gap-2.5">
        <button type="button" className="btn btn-tonal w-full" onClick={onSave} aria-busy={busy === "save"} data-testid="save-card">
          {note === c.cardSaved ? <Check size={20} aria-hidden /> : <Download size={20} aria-hidden />}
          {busy === "save" ? c.cardPreparing : c.saveCard}
        </button>
        <button type="button" className="btn btn-tonal w-full" onClick={onShare} aria-busy={busy === "share"}>
          <Share2 size={20} aria-hidden /> {busy === "share" ? c.cardPreparing : c.shareCard}
        </button>
      </div>
      <p className="text-small text-sub empty:hidden" role="status">
        {note}
      </p>
    </div>
  );
}

/** 1080 × auto picture of the card. Returns no blob if any character would draw as a box. */
export async function drawCard(card: CardContent): Promise<{ blob: Blob | null; missing: string[] }> {
  const stack = fontStack();
  const all = [card.title, card.company, card.registered ?? "", card.keepImage, BRAND_NAME, ...card.rows.flatMap((r) => [r.label, r.value])].join(" ");
  await loadFontsFor(all, stack);
  const missing = [...new Set([...missingGlyphs(all, 400), ...missingGlyphs(all, 700)])];
  if (missing.length > 0) return { blob: null, missing };

  const W = 1080;
  const PAD = 72;
  const BAND = 28;
  const inner = W - PAD * 2 - BAND - 56;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  // Lay out first, to know the height.
  type Line = { text: string; font: string; fill: string; x: number; align: CanvasTextAlign; dy: number };
  const lines: Line[] = [];
  const left = PAD + BAND + 56;
  const add = (text: string, font: string, fill: string, dy: number, x = left, align: CanvasTextAlign = "left") =>
    lines.push({ text, font, fill, x, align, dy });

  ctx.font = fontSpec(700, 40, stack);
  for (const [i, l] of wrapText(ctx, card.company, inner).entries()) add(l, fontSpec(700, 40, stack), color.ink, i === 0 ? 0 : 52);
  if (card.registered) {
    ctx.font = fontSpec(400, 28, stack);
    for (const l of wrapText(ctx, card.registered, inner)) add(l, fontSpec(400, 28, stack), color.pine, 44);
  }
  ctx.font = fontSpec(700, 64, stack);
  for (const [i, l] of wrapText(ctx, card.title, inner).entries()) add(l, fontSpec(700, 64, stack), color.ink, i === 0 ? 104 : 76);

  let dy = 92;
  for (const r of card.rows) {
    const vFont = fontSpec(r.strong ? 700 : 400, 34, stack);
    ctx.font = fontSpec(400, 30, stack);
    add(r.label, fontSpec(400, 30, stack), color.sub, dy);
    ctx.font = vFont;
    const vl = wrapText(ctx, r.value, inner);
    for (const l of vl) add(l, vFont, color.ink, 44);
    dy = 64;
  }
  ctx.font = fontSpec(400, 28, stack);
  for (const [i, l] of wrapText(ctx, card.keepImage, inner).entries()) add(l, fontSpec(400, 28, stack), color.sub, i === 0 ? 88 : 40);

  const top = PAD + 96;
  const contentH = lines.reduce((h, l) => h + l.dy, 0);
  const cardH = contentH + 96 + 80;
  const H = top + cardH + PAD + 40;
  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = color.mist;
  ctx.fillRect(0, 0, W, H);
  // Card with a lock-green band on the left (the certificate look on the page).
  const cx = PAD;
  const cy = top - 40;
  const cw = W - PAD * 2;
  roundRect(ctx, cx, cy, cw, cardH, 32);
  ctx.save();
  ctx.shadowColor = "rgba(23,35,33,0.12)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = color.surface;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, cx, cy, cw, cardH, 32);
  ctx.clip();
  ctx.fillStyle = color.lock;
  ctx.fillRect(cx, cy, BAND, cardH);
  ctx.restore();

  ctx.textBaseline = "alphabetic";
  let y = top + 40;
  for (const l of lines) {
    y += l.dy;
    ctx.font = l.font;
    ctx.fillStyle = l.fill;
    ctx.textAlign = l.align;
    ctx.fillText(l.text, l.x, y);
  }

  // Footer under the card.
  ctx.textAlign = "center";
  ctx.fillStyle = color.sub;
  ctx.font = fontSpec(400, 26, stack);
  ctx.fillText(BRAND_NAME, W / 2, H - PAD + 8);

  return { blob: await canvasToBlob(canvas), missing: [] };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
