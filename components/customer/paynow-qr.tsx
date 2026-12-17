"use client";

import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { useT } from "@/components/i18n/provider";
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

  const display = proxyType === "mobile" ? formatSgPhoneDisplay(proxyValue) : proxyValue.toUpperCase();
  const copyValue = proxyType === "mobile" ? `+${proxyValue.replace(/\D/g, "")}` : proxyValue.toUpperCase();

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {payload ? (
        <div className="rounded-btn bg-surface p-2.5">
          <QRCodeSVG value={payload} size={size} level="M" marginSize={0} fgColor="#111B17" title={c.qrTitle(formatMoney(amountCents))} />
        </div>
      ) : (
        <p className="text-center text-secondary font-bold text-amber-ink">
          {c.qrUnavailable(formatMoney(amountCents))}
        </p>
      )}
      <p className="text-center text-secondary">{c.scan}</p>
      {showCopy && (
        <>
          <p className="-mt-1 text-center text-small text-sub">{c.prefilled}</p>
          <CopyRow label={c.payTo} value={display} copy={copyValue} what={c.paynowNumber} />
          {reference && <CopyRow label={c.reference} value={reference} copy={reference} what={c.referenceWord} />}
        </>
      )}
    </div>
  );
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
