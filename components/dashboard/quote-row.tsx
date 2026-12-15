"use client";

import { Check, Eye, FileText, LoaderCircle, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import type { DashboardActions } from "@/lib/dashboard-types";
import { balanceCents, formatSGD } from "@/lib/money";
import { formatSgPhoneDisplay } from "@/lib/phone";
import { quoteAge } from "@/lib/pipeline";
import type { OwnerAction } from "@/lib/status";
import { formatSgDate, formatSgDateTime, relativeAge } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, chaseMessage, depositNotReceivedMessage, waLink } from "@/lib/whatsapp";
import { StatusChip } from "./status-chip";

/** What to tell the contractor after an action works. */
function successText(action: OwnerAction, q: Quote): string {
  const name = q.customer_name;
  switch (action) {
    case "owner_confirm_deposit":
      return `Slot locked for ${name}.`;
    case "owner_reject_deposit":
      return `Marked as not received. Let ${name} know on WhatsApp.`;
    case "owner_mark_done":
      return q.status === "unpaid_balance"
        ? `Job done. ${formatSGD(balanceCents(q.total_cents, q.deposit_cents))} balance to collect from ${name}.`
        : `Job done and paid. ${name}'s warranty card is ready.`;
    case "owner_mark_paid":
      return `Paid in full. ${name}'s warranty card is ready.`;
    case "owner_cancel":
      return `Job for ${name} cancelled.`;
  }
}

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
  /** Called with the updated quote and, after an owner action, a short confirmation. */
  onUpdated: (q: Quote, message?: string) => void;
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
      onUpdated(res.quote, successText(action, res.quote));
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  function chase() {
    // Fire and forget: the WhatsApp link opens immediately; the count updates in the background.
    actions.recordChase(quote.id).catch(() => undefined);
    onUpdated({ ...quote, chase_count: quote.chase_count + 1, last_chased_at: new Date().toISOString() });
  }

  const icon = (a: OwnerAction, Fallback: typeof Check) =>
    busy === a ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Fallback size={18} aria-hidden />;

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
  const chaseLabel = quote.chase_count === 0 ? "Chase" : quote.chase_count === 1 ? "Send reminder" : "Final follow-up";
  const cancellable = quote.status === "pending" || quote.status === "deposit_claimed" || quote.status === "slot_locked";
  const now = new Date(nowMs + offsetMs);

  return (
    <li className="card animate-rise flex flex-col p-0">
      <div className="flex-1 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{quote.customer_name}</p>
            <p className="text-sm text-ink-soft tabular-nums">{formatSgPhoneDisplay(quote.customer_phone)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-lg font-extrabold text-ink tabular-nums">{formatSGD(quote.total_cents)}</p>
            {quote.deposit_cents > 0 && quote.status !== "completed" && quote.status !== "cancelled" && (
              <p className="text-xs text-ink-soft tabular-nums">{formatSGD(quote.deposit_cents)} deposit</p>
            )}
          </div>
        </div>

        <p className="mt-2 line-clamp-2 text-sm text-ink">{quote.service_scope}</p>
        <p className="line-clamp-1 text-sm text-ink-soft">{quote.proposed_slot}</p>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusChip status={quote.status} age={age} />
          <span className="text-xs text-ink-soft">
            {quote.invoice_number} · sent {relativeAge(quote.sent_at, now)}
            {quote.status === "pending" && quote.chase_count > 0 && ` · chased ${quote.chase_count}x`}
          </span>
        </div>

        {quote.status === "pending" && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={chaseUrl} target="_blank" rel="noopener noreferrer" onClick={chase} className={`btn ${age === "fresh" ? "btn-outline" : "btn-wa"}`}>
              <MessageCircle size={18} aria-hidden /> {chaseLabel}
            </a>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy !== null}
              onClick={() => run("owner_confirm_deposit", "Lock this slot? Only do this if the deposit has arrived in your bank, or you agreed to waive it.")}
            >
              {icon("owner_confirm_deposit", Check)} Got deposit
            </button>
          </div>
        )}

        {quote.status === "deposit_claimed" && (
          <div className="mt-3 rounded-md bg-wait-soft p-3">
            <p className="text-sm font-medium text-ink">
              {quote.customer_name} tapped &ldquo;I have paid&rdquo; for {formatSGD(quote.deposit_cents)}
              {quote.deposit_claimed_at && <span className="text-ink-soft"> ({formatSgDateTime(quote.deposit_claimed_at)})</span>}. Check your bank
              app before you confirm.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-pay" disabled={busy !== null} onClick={() => run("owner_confirm_deposit")}>
                {icon("owner_confirm_deposit", Check)} Received
              </button>
              <button type="button" className="btn btn-danger" disabled={busy !== null} onClick={() => run("owner_reject_deposit")}>
                {icon("owner_reject_deposit", X)} Not received
              </button>
            </div>
          </div>
        )}

        {notReceivedUrl && (
          <a href={notReceivedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-wa mt-3 w-full" onClick={() => setNotReceivedUrl(null)}>
            <MessageCircle size={18} aria-hidden /> Tell {quote.customer_name} on WhatsApp
          </a>
        )}

        {quote.status === "slot_locked" && (
          <button type="button" className="btn btn-dark mt-3 w-full" disabled={busy !== null} onClick={() => run("owner_mark_done")}>
            {icon("owner_mark_done", Check)} Mark job done
          </button>
        )}

        {quote.status === "unpaid_balance" && (
          <div className="mt-3 rounded-md bg-overdue-soft p-3">
            <p className="text-sm font-semibold text-overdue">
              {formatSGD(balance)} balance owed
              {quote.job_done_at && <span className="font-normal"> · job done {relativeAge(quote.job_done_at, now)}</span>}
            </p>
            {quote.balance_claimed_at && (
              <p className="mt-1 text-sm text-ink">
                {quote.customer_name} says the balance is paid ({formatSgDateTime(quote.balance_claimed_at)}). Check your bank app.
              </p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <a href={balanceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-wa">
                <MessageCircle size={18} aria-hidden /> Chase
              </a>
              <button type="button" className="btn btn-pay" disabled={busy !== null} onClick={() => run("owner_mark_paid")}>
                {icon("owner_mark_paid", Check)} Paid in full
              </button>
            </div>
          </div>
        )}

        {quote.status === "completed" && quote.warranty_expiry && (
          <p className="mt-2 text-sm text-ok">Paid in full. Warranty until {formatSgDate(quote.warranty_expiry)}.</p>
        )}

        {error && (
          <p className="mt-3 rounded-md bg-overdue-soft p-3 text-sm text-overdue" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="flex border-t border-line text-sm">
        <a href={`${previewBase}${quote.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost flex-1 rounded-none rounded-bl-card text-sm"
          aria-label={`Preview ${quote.customer_name}'s quote page`}>
          <Eye size={16} aria-hidden /> Preview
        </a>
        <a
          href={`${previewBase}${quote.id}/invoice`}
          target="_blank"
          rel="noopener noreferrer"
          className={`btn btn-ghost flex-1 rounded-none border-l border-line text-sm ${cancellable ? "" : "rounded-br-card"}`}
        >
          <FileText size={16} aria-hidden /> Invoice
        </a>
        {cancellable && (
          <button
            type="button"
            className="btn btn-ghost flex-1 rounded-none rounded-br-card border-l border-line text-sm"
            disabled={busy !== null}
            onClick={() => run("owner_cancel", `Cancel the job for ${quote.customer_name}? This cannot be undone.`)}
          >
            {busy === "owner_cancel" ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <X size={16} aria-hidden />} Cancel
          </button>
        )}
      </div>
    </li>
  );
}
