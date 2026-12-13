"use client";

import { Check, Eye, FileText, LoaderCircle, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import type { DashboardActions } from "@/lib/dashboard-types";
import { balanceCents, formatSGD } from "@/lib/money";
import { formatSgPhoneDisplay } from "@/lib/phone";
import { quoteAge, type Age } from "@/lib/pipeline";
import { STATUS_LABEL, type OwnerAction } from "@/lib/status";
import { formatSgDate, formatSgDateTime, relativeAge } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, chaseMessage, depositNotReceivedMessage, waLink } from "@/lib/whatsapp";

const AGE_STYLE: Record<Age, string> = {
  fresh: "border-slate-200 bg-white",
  amber: "border-amber-300 bg-amber-50",
  red: "border-red-300 bg-red-50",
};

const STATUS_STYLE: Record<Quote["status"], string> = {
  pending: "bg-slate-100 text-slate-700",
  deposit_claimed: "bg-amber-100 text-amber-800",
  slot_locked: "bg-brand-100 text-brand-700",
  unpaid_balance: "bg-red-100 text-red-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-slate-100 text-slate-500",
};

export function QuoteRow({
  quote,
  actions,
  companyName,
  linkBase,
  previewBase,
  nowMs,
  offsetMs,
  onUpdated,
}: {
  quote: Quote;
  actions: DashboardActions;
  companyName: string;
  linkBase: string;
  previewBase: string;
  nowMs: number;
  offsetMs: number;
  onUpdated: (q: Quote) => void;
}) {
  const [busy, setBusy] = useState<OwnerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notReceivedUrl, setNotReceivedUrl] = useState<string | null>(null);

  const age = quoteAge(quote, new Date(nowMs), offsetMs);
  const link = `${linkBase}${quote.id}`;
  const balance = balanceCents(quote.total_cents, quote.deposit_cents);

  async function run(action: OwnerAction, confirmText?: string) {
    if (busy) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(action);
    setError(null);
    try {
      const res = await actions.ownerAction(quote.id, action);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (action === "owner_reject_deposit") {
        setNotReceivedUrl(
          waLink(quote.customer_phone, depositNotReceivedMessage({ customerName: quote.customer_name, depositCents: quote.deposit_cents, link })),
        );
      }
      onUpdated(res.quote);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function chase() {
    // Fire and forget: the WhatsApp link opens immediately; the count updates in the background.
    actions.recordChase(quote.id).catch(() => undefined);
    onUpdated({ ...quote, chase_count: quote.chase_count + 1, last_chased_at: new Date().toISOString() });
  }

  const spinner = (a: OwnerAction) => (busy === a ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : null);

  const chaseUrl = waLink(
    quote.customer_phone,
    chaseMessage(quote.chase_count, {
      customerName: quote.customer_name,
      companyName,
      serviceScope: quote.service_scope,
      proposedSlot: quote.proposed_slot,
      link,
    }),
  );

  const balanceUrl = waLink(
    quote.customer_phone,
    balanceChaseMessage({ customerName: quote.customer_name, companyName, totalCents: quote.total_cents, depositCents: quote.deposit_cents, link }),
  );

  return (
    <li className={`rounded-2xl border p-4 shadow-sm ${AGE_STYLE[age]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{quote.customer_name}</p>
          <p className="text-sm text-slate-600">{formatSgPhoneDisplay(quote.customer_phone)}</p>
        </div>
        <div className="text-right">
          <p className="font-bold tabular-nums">{formatSGD(quote.total_cents)}</p>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[quote.status]}`}>
            {STATUS_LABEL[quote.status]}
          </span>
        </div>
      </div>

      <p className="mt-2 text-sm text-slate-700">{quote.service_scope}</p>
      <p className="text-sm text-slate-500">
        {quote.proposed_slot} · {quote.invoice_number} · sent {relativeAge(quote.sent_at, new Date(nowMs + offsetMs))}
      </p>

      {quote.status === "pending" && age !== "fresh" && (
        <div className="mt-3">
          <p className={`text-sm font-medium ${age === "red" ? "text-red-800" : "text-amber-800"}`}>
            No reply for over {age === "red" ? "48" : "24"} hours.
            {quote.chase_count > 0 && ` Chased ${quote.chase_count}x${quote.last_chased_at ? `, last ${formatSgDateTime(quote.last_chased_at)}` : ""}.`}
          </p>
          <a href={chaseUrl} target="_blank" rel="noopener noreferrer" onClick={chase} className="btn btn-wa mt-2 w-full">
            <MessageCircle size={18} aria-hidden />
            {quote.chase_count === 0 ? "Chase Quote on WhatsApp" : quote.chase_count === 1 ? "Send slot reminder" : "Send final follow-up"}
          </a>
        </div>
      )}

      {quote.status === "deposit_claimed" && (
        <div className="mt-3 rounded-xl bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-900">
            Customer says they paid {formatSGD(quote.deposit_cents)}. Check your bank app.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-pay" disabled={busy !== null} onClick={() => run("owner_confirm_deposit")}>
              {spinner("owner_confirm_deposit") ?? <Check size={18} aria-hidden />} Received
            </button>
            <button type="button" className="btn btn-danger" disabled={busy !== null} onClick={() => run("owner_reject_deposit")}>
              {spinner("owner_reject_deposit") ?? <X size={18} aria-hidden />} Not received
            </button>
          </div>
        </div>
      )}

      {notReceivedUrl && (
        <a href={notReceivedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-wa mt-3 w-full" onClick={() => setNotReceivedUrl(null)}>
          <MessageCircle size={18} aria-hidden /> Tell customer on WhatsApp
        </a>
      )}

      {quote.status === "pending" && (
        <button type="button" className="btn btn-outline mt-3 w-full" disabled={busy !== null} onClick={() => run("owner_confirm_deposit", "Mark this slot as locked? Only do this if the deposit has arrived or you agreed to waive it.")}>
          {spinner("owner_confirm_deposit") ?? <Check size={18} aria-hidden />} Deposit received, lock slot
        </button>
      )}

      {quote.status === "slot_locked" && (
        <button type="button" className="btn btn-primary mt-3 w-full" disabled={busy !== null} onClick={() => run("owner_mark_done")}>
          {spinner("owner_mark_done") ?? <Check size={18} aria-hidden />} Mark Job Done
        </button>
      )}

      {quote.status === "unpaid_balance" && (
        <div className="mt-3 rounded-xl bg-red-50 p-3">
          <p className="text-sm font-semibold text-red-900">Balance owed: {formatSGD(balance)}</p>
          {quote.balance_claimed_at && (
            <p className="mt-1 text-sm text-red-900">
              Customer says they paid the balance ({formatSgDateTime(quote.balance_claimed_at)}). Check your bank app.
            </p>
          )}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <a href={balanceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-wa">
              <MessageCircle size={18} aria-hidden /> Chase Balance on WhatsApp
            </a>
            <button type="button" className="btn btn-pay" disabled={busy !== null} onClick={() => run("owner_mark_paid")}>
              {spinner("owner_mark_paid") ?? <Check size={18} aria-hidden />} Mark Fully Paid
            </button>
          </div>
        </div>
      )}

      {quote.status === "completed" && quote.warranty_expiry && (
        <p className="mt-2 text-sm text-green-800">Paid in full. Warranty until {formatSgDate(quote.warranty_expiry)}.</p>
      )}

      {error && (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/70 pt-3">
        <a href={`${previewBase}${quote.id}/invoice`} target="_blank" rel="noopener noreferrer" className="btn btn-outline flex-1">
          <FileText size={18} aria-hidden /> PDF Invoice
        </a>
        <a href={`${previewBase}${quote.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline flex-1">
          <Eye size={18} aria-hidden /> Preview Customer View
        </a>
        {(quote.status === "pending" || quote.status === "deposit_claimed" || quote.status === "slot_locked") && (
          <button type="button" className="btn btn-ghost w-full text-sm text-slate-500" disabled={busy !== null} onClick={() => run("owner_cancel", "Cancel this job? This cannot be undone.")}>
            {spinner("owner_cancel")} Cancel job
          </button>
        )}
      </div>
    </li>
  );
}
