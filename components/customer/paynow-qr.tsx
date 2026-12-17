"use client";

import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/money";
import { buildPayNowPayload, type PayNowProxyType } from "@/lib/paynow";
import { formatSgPhoneDisplay } from "@/lib/phone";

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

  const display = proxyType === "mobile" ? formatSgPhoneDisplay(proxyValue) : proxyValue.toUpperCase();
  const copyValue = proxyType === "mobile" ? `+${proxyValue.replace(/\D/g, "")}` : proxyValue.toUpperCase();

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {payload ? (
        <div className="rounded-btn bg-surface p-2.5">
          <QRCodeSVG value={payload} size={size} level="M" marginSize={0} fgColor="#111B17" title={`PayNow QR for ${formatMoney(amountCents)}`} />
        </div>
      ) : (
        <p className="text-center text-secondary font-bold text-amber-ink">
          QR code unavailable. Please PayNow {formatMoney(amountCents)} to the number below.
        </p>
      )}
      <p className="text-center text-secondary">Scan with any bank app (PayNow)</p>
      {showCopy && (
        <>
          <p className="-mt-1 text-center text-small text-sub">The amount and reference are filled in for you.</p>
          <CopyRow label="PayNow to" value={display} copy={copyValue} what="PayNow number" />
          {reference && <CopyRow label="Reference" value={reference} copy={reference} what="reference" />}
        </>
      )}
    </div>
  );
}

/** A white row inside the mist panel: label, value, and a Copy button for paying from the same phone. */
function CopyRow({ label, value, copy, what }: { label: string; value: string; copy: string; what: string }) {
  const [copied, setCopied] = useState(false);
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
        <span className="text-sub">{label}</span> <b className="font-bold tracking-[0.04em] break-all">{value}</b>
      </span>
      <button type="button" onClick={onCopy} className="btn btn-tonal min-h-11 shrink-0 px-3.5 text-secondary" aria-label={`Copy ${what}`}>
        {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? `${what} copied` : ""}
      </span>
    </div>
  );
}
