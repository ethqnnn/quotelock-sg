"use client";

import { Check, Copy, Download } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useRef, useState } from "react";
import { useT } from "@/components/i18n/provider";
import { canvasToBlob, fontSpec, fontStack, loadFontsFor, savePicture, wrapText } from "@/lib/canvas-image";
import { centsToDecimalString, formatMoney } from "@/lib/money";
import { color } from "@/lib/tokens";
import { buildPayNowPayload, type PayNowProxyType } from "@/lib/paynow";

export function PayNowQr({
  proxyType,
  proxyValue,
  amountCents,
  merchantName,
  reference,
  nowMs,
  size = 176,
  showCopy = true,
}: {
  proxyType: PayNowProxyType;
  proxyValue: string;
  amountCents: number;
  merchantName: string;
  reference?: string | null;
  nowMs: number;
  size?: number;
  showCopy?: boolean;
}) {
  const c = useT().customer;

  const payload = useMemo(() => {
    try {
      return buildPayNowPayload({
        proxyType,
        proxyValue,
        amountCents,
        merchantName,
        reference: reference ?? undefined,
        now: new Date(nowMs),
      });
    } catch {
      return null;
    }
  }, [proxyType, proxyValue, amountCents, merchantName, reference, nowMs]);

  // Follow the contractor's PayNow type: a mobile number is shown and copied as the 8 local digits
  // (bank apps put +65 in front themselves); a UEN is labelled as one. Never "UEN" for a mobile.
  const isMobile = proxyType === "mobile";
  const local = proxyValue.replace(/\D/g, "").slice(-8);
  const display = isMobile ? `${local.slice(0, 4)} ${local.slice(4)}` : proxyValue.toUpperCase();
  const copyValue = isMobile ? local : proxyValue.toUpperCase();
  const amount = formatMoney(amountCents);
  const qrBox = useRef<HTMLDivElement>(null);

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {payload ? (
        <div ref={qrBox} className="rounded-btn bg-surface p-2.5">
          <QRCodeSVG value={payload} size={size} level="M" marginSize={0} fgColor={color.ink} title={c.qrTitle(amount)} />
        </div>
      ) : (
        <p className="text-center text-secondary font-bold text-amber-ink">
          {c.qrUnavailable(amount)}
        </p>
      )}
      <p className="text-center text-secondary">{c.scan}</p>
      {showCopy && (
        <>
          <p className="-mt-1 text-center text-small text-sub">{c.prefilled}</p>
          {payload && <SaveQrButton box={qrBox} amount={amount} merchantName={merchantName} reference={reference ?? null} />}
          <div className="mt-1 flex w-full flex-col gap-2.5 border-t border-line pt-3.5">
            <h3 className="text-base font-bold">{c.stepsTitle}</h3>
            <ol className="flex flex-col gap-2 text-base">
              {payload && <Step n={1}>{c.step1}</Step>}
              <Step n={payload ? 2 : 1}>{c.step2(amount, reference ?? null, merchantName)}</Step>
            </ol>
            <CopyRow label={isMobile ? c.payTo : c.payToUen} value={display} copy={copyValue} what={c.paynowNumber} />
            <CopyRow label={c.amountLabel} value={amount} copy={centsToDecimalString(amountCents)} what={c.amountWord} />
            {reference && <CopyRow label={c.reference} value={reference} copy={reference} what={c.referenceWord} />}
            <ol className="flex flex-col gap-2 text-base" start={payload ? 3 : 2}>
              <Step n={payload ? 3 : 2}>{c.step3(amount)}</Step>
            </ol>
            <p className="text-small text-sub">{c.reassure(merchantName)}</p>
          </div>
        </>
      )}
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-small font-bold text-pine ring-1 ring-line" aria-hidden>
        {n}
      </span>
      <span className="min-w-0 pt-px">{children}</span>
    </li>
  );
}

/**
 * "Save QR code": the QR as a picture with the amount, business and reference under it, made on the
 * phone. For paying from the same phone: the bank app scans it from the photo gallery.
 */
function SaveQrButton({ box, amount, merchantName, reference }: { box: React.RefObject<HTMLDivElement | null>; amount: string; merchantName: string; reference: string | null }) {
  const c = useT().customer;
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  async function save() {
    const svg = box.current?.querySelector("svg");
    if (!svg || state === "busy") return;
    setState("busy");
    try {
      const blob = await drawQrPicture(svg, amount, merchantName, reference);
      const res = await savePicture(blob, `PayNow-${reference ?? "QR"}.png`);
      setState(res === "cancelled" ? "idle" : "saved");
      if (res !== "cancelled") window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("idle");
    }
  }
  return (
    <button type="button" onClick={save} className="btn btn-tonal w-full" aria-busy={state === "busy"} data-testid="save-qr">
      {state === "saved" ? <Check size={20} aria-hidden /> : <Download size={20} aria-hidden />}
      {state === "saved" ? c.qrSaved : c.saveQr}
    </button>
  );
}

async function drawQrPicture(svg: SVGSVGElement, amount: string, merchantName: string, reference: string | null): Promise<Blob> {
  const W = 720;
  const QR = 520;
  const stack = fontStack();
  const lines = [amount, merchantName, reference ?? ""].join(" ");
  await loadFontsFor(lines, stack);
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(copy);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await img.decode();

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = fontSpec(700, 34, stack);
  const nameLines = wrapText(ctx, merchantName, W - 120).slice(0, 2);
  const H = 100 + QR + 70 + nameLines.length * 44 + (reference ? 50 : 0) + 60;
  canvas.width = W;
  canvas.height = H;
  ctx.fillStyle = color.surface;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color.ink;
  ctx.font = fontSpec(700, 52, stack);
  ctx.fillText(`PayNow ${amount}`, W / 2, 80);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, (W - QR) / 2, 110, QR, QR);
  let y = 110 + QR + 70;
  ctx.font = fontSpec(700, 34, stack);
  for (const l of nameLines) {
    ctx.fillText(l, W / 2, y);
    y += 44;
  }
  if (reference) {
    ctx.fillStyle = color.sub;
    ctx.font = fontSpec(400, 30, stack);
    ctx.fillText(reference, W / 2, y + 4);
  }
  return canvasToBlob(canvas);
}

/** A white row inside the mist panel: label, value, and a Copy button for paying from the same phone. */
function CopyRow({ label, value, copy, what }: { label: string; value: string; copy: string; what: string }) {
  const [copied, setCopied] = useState(false);
  const t = useT();
  async function onCopy() {
    try {
      await navigator.clipboard.writeText(copy);
    } catch {
      // Older Android WebViews: fall back to a hidden textarea.
      const ta = document.createElement("textarea");
      ta.value = copy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex w-full items-center justify-between gap-2 rounded-btn bg-surface py-1 pr-1 pl-3.5">
      <span className="min-w-0 text-base">
        <span className="text-sub">{label}</span> <b className="inline-block font-bold tracking-[0.04em] whitespace-nowrap">{value}</b>
      </span>
      <button type="button" onClick={onCopy} className="btn btn-tonal min-h-11 shrink-0 px-3.5 text-secondary" aria-label={t.customer.copyWhat(what)}>
        {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
        {copied ? t.common.copied : t.common.copy}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? t.customer.copiedWhat(what) : ""}
      </span>
    </div>
  );
}
