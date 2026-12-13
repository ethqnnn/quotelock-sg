"use client";

import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { formatSGD } from "@/lib/money";
import { buildPayNowPayload, type PayNowProxyType } from "@/lib/paynow";
import { formatSgPhoneDisplay } from "@/lib/phone";

export function PayNowQr({
  proxyType,
  proxyValue,
  amountCents,
  merchantName,
  reference,
  nowMs,
  size = 220,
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
  const [copied, setCopied] = useState(false);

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

  async function copy() {
    try {
      await navigator.clipboard.writeText(copyValue);
    } catch {
      // Older Android WebViews: fall back to a hidden textarea.
      const ta = document.createElement("textarea");
      ta.value = copyValue;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col items-center">
      {payload ? (
        <div className="rounded-2xl border-4 border-[#7c1a78] bg-white p-3">
          <QRCodeSVG value={payload} size={size} level="M" marginSize={0} title={`PayNow QR for ${formatSGD(amountCents)}`} />
        </div>
      ) : (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          QR code unavailable. Please PayNow {formatSGD(amountCents)} to the ID below.
        </p>
      )}
      <p className="mt-2 text-sm text-slate-600">
        Scan with your banking app. Amount: <strong className="text-slate-900">{formatSGD(amountCents)}</strong>
      </p>
      {showCopy && (
        <button type="button" onClick={copy} className="btn btn-outline mt-3 w-full">
          {copied ? <Check size={18} className="text-pay-600" aria-hidden /> : <Copy size={18} aria-hidden />}
          {copied ? "Copied!" : `Copy PayNow ID (${proxyType === "uen" ? "UEN" : "Mobile"}: ${display})`}
        </button>
      )}
    </div>
  );
}
