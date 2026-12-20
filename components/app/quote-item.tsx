"use client";

import { Check, Eye, FileText, Image as ImageIcon, Lock, MessageCircle, MoreHorizontal, X } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "@/components/i18n/provider";
import { Button, buttonClass } from "@/components/ui/button";
import { RoundIconButton } from "@/components/ui/round-icon-button";
import { Sheet } from "@/components/ui/sheet";
import type { ToastData } from "@/components/ui/toast";
import type { DashboardActions } from "@/lib/dashboard-types";
import { balanceCents, formatMoney } from "@/lib/money";
import { formatSgPhoneDisplay } from "@/lib/phone";
import type { Lang } from "@/lib/i18n";
import { serverText } from "@/lib/i18n";
import { dayLabel, quoteSlot, quoteSlotText } from "@/lib/slots";
import type { OwnerAction } from "@/lib/status";
import { statusLine, TONE_CLASS } from "@/lib/status-line";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, chaseMessage, depositNotReceivedMessage, slotLockedMessage, waLink } from "@/lib/whatsapp";

export interface QuoteContext {
  actions: DashboardActions;
  companyName: string;
  /** Absolute prefix for links sent to customers. */
  linkBase: string;
  /** Prefix for the contractor's own preview links (/q/ or /try/q/). */
  previewBase: string;
  nowMs: number;
  /** Demo only: pretend time has passed. */
  offsetMs?: number;
  /** Demo only: sample customers share one phone number, so customers are told apart by name too. */
  groupByName?: boolean;
}

/** "3 × Chemical wash, Thu 17 Dec": job and day, or the old free-text slot. */
export function jobAndDay(q: Quote, lang: Lang = "en"): string {
  const s = quoteSlot(q);
  return `${q.service_scope}${lang === "zh" ? "，" : ", "}${s ? dayLabel(s.date, lang) : q.proposed_slot}`;
}

function openWhatsApp(url: string) {
  const w = window.open(url, "_blank");
  if (w) w.opener = null;
}

/**
 * One quote as a list row: name and amount, job and day, a status sentence, and the buttons for what
 * to do next. `prominent` makes "I got it, lock the slot" the screen's one pine button.
 * `showMore` adds the ⋯ sheet (preview, invoice, cancel).
 */
export function QuoteItem({
  quote: q,
  ctx,
  onUpdated,
  prominent = false,
  showMore = false,
  returning = false,
}: {
  quote: Quote;
  ctx: QuoteContext;
  onUpdated: (q: Quote, toast?: ToastData) => void;
  prominent?: boolean;
  showMore?: boolean;
  /** A returning customer: an earlier job of theirs is done (lib/repeat.ts). */
  returning?: boolean;
}) {
  const [busy, setBusy] = useState<OwnerAction | null>(null);
  /** Set at once on tap (state only updates on the next render, so two quick taps could both start). */
  const running = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { lang, t } = useI18n();
  const it = t.item;

  const now = new Date(ctx.nowMs);
  const line = statusLine(q, now, ctx.offsetMs ?? 0, lang);
  const link = `${ctx.linkBase}${q.id}`;
  const balance = balanceCents(q.total_cents, q.deposit_cents);
  /** Messages to the customer go in the quote's language; the screen is in the contractor's. */
  const cl = q.customer_language ?? "en";
  const slot = quoteSlotText(q, lang);
  const customerSlot = quoteSlotText(q, cl);
  const amount = q.status === "unpaid_balance" ? balance : q.total_cents;

  async function run(action: OwnerAction): Promise<Quote | null> {
    if (running.current) return null;
    running.current = true;
    setBusy(action);
    setError(null);
    try {
      // The status this card shows: the server refuses if the job has moved on since.
      const res = await ctx.actions.ownerAction(q.id, action, q.status);
      if (!res.ok) {
        const message = serverText(t, res.error);
        setError(message);
        // The job as it is now (another tab or the customer changed it): show that instead. The toast
        // stays even if the card moves to another group.
        if (res.quote) onUpdated(res.quote, { message });
        return null;
      }
      return res.quote;
    } catch {
      setError(t.common.offline);
      return null;
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  async function lockSlot() {
    const updated = await run("owner_confirm_deposit");
    if (!updated) return;
    // SlotLock cannot message customers itself: open WhatsApp with the confirmation ready to send.
    const url = waLink(q.customer_phone, slotLockedMessage({ customerName: q.customer_name, companyName: ctx.companyName, slot: customerSlot, depositCents: q.deposit_cents, link }, cl));
    openWhatsApp(url);
    onUpdated(updated, { message: it.lockedToast(q.customer_name), actionLabel: it.whatsapp, onAction: () => openWhatsApp(url) });
  }

  async function notReceived() {
    const updated = await run("owner_reject_deposit");
    if (!updated) return;
    const url = waLink(q.customer_phone, depositNotReceivedMessage({ customerName: q.customer_name, depositCents: q.deposit_cents, link }, cl));
    openWhatsApp(url);
    onUpdated(updated, { message: it.notReceivedToast(q.customer_name), actionLabel: it.whatsapp, onAction: () => openWhatsApp(url) });
  }

  async function simple(action: OwnerAction, done: (u: Quote) => string) {
    const updated = await run(action);
    if (updated) onUpdated(updated, { message: done(updated) });
  }

  function chased() {
    // Fire and forget: WhatsApp opens straight away; the count updates in the background.
    ctx.actions.recordChase(q.id).catch(() => undefined);
    onUpdated({ ...q, chase_count: q.chase_count + 1, last_chased_at: new Date().toISOString() });
  }

  const chaseUrl = waLink(
    q.customer_phone,
    chaseMessage(q.chase_count, { customerName: q.customer_name, companyName: ctx.companyName, serviceScope: q.service_scope, proposedSlot: customerSlot, link }, cl),
  );
  const balanceUrl = waLink(
    q.customer_phone,
    balanceChaseMessage({ customerName: q.customer_name, companyName: ctx.companyName, totalCents: q.total_cents, depositCents: q.deposit_cents, link, warrantyDays: q.warranty_days }, cl),
  );
  const chaseLabel = q.chase_count === 0 ? it.chase0 : q.chase_count === 1 ? it.chase1 : it.chase2;
  const cancellable = q.status === "pending" || q.status === "deposit_claimed" || q.status === "slot_locked";
  const btnRow = "flex flex-col gap-2 sm:flex-row sm:flex-wrap";

  // The payment screenshot, through a short-lived signed link (app/app/proof/[id]). Only real quotes
  // have a file; it is deleted 90 days after upload.
  const proofLink = q.proof_path ? (
    <a href={`/app/proof/${q.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 self-start text-secondary font-bold text-pine underline-offset-2 hover:underline">
      <ImageIcon size={18} aria-hidden /> {it.seeProof}
    </a>
  ) : null;

  let actions: React.ReactNode = null;
  if (q.status === "pending") {
    actions = (
      <a href={chaseUrl} target="_blank" rel="noopener noreferrer" onClick={chased} className={buttonClass("tonal", "w-full sm:w-auto")}>
        <MessageCircle size={18} aria-hidden /> {chaseLabel}
      </a>
    );
  } else if (q.status === "deposit_claimed") {
    actions = (
      <>
        <p className="text-secondary text-sub">{it.checkBank(formatMoney(q.deposit_cents), q.customer_name)}</p>
        {proofLink}
        <div className={btnRow}>
          <Button
            variant={prominent ? "primary" : "tonal"}
            icon={Lock}
            busy={busy === "owner_confirm_deposit"}
            disabled={busy !== null}
            className={prominent ? "min-h-13 w-full sm:w-auto" : "w-full sm:w-auto"}
            onClick={lockSlot}
          >
            {it.lockSlot}
          </Button>
          <Button variant="ghost" busy={busy === "owner_reject_deposit"} disabled={busy !== null} className="w-full sm:w-auto" onClick={notReceived}>
            {it.notReceived}
          </Button>
        </div>
      </>
    );
  } else if (q.status === "slot_locked") {
    actions = (
      <Button
        variant="tonal"
        icon={Check}
        busy={busy === "owner_mark_done"}
        className="w-full sm:w-auto"
        onClick={() =>
          simple("owner_mark_done", (u) =>
            u.status === "unpaid_balance"
              ? it.doneBalance(formatMoney(balanceCents(u.total_cents, u.deposit_cents)), u.customer_name)
              : u.warranty_days > 0
                ? it.donePaid(u.customer_name)
                : it.donePaidReceipt(u.customer_name),
          )
        }
      >
        {it.markDone}
      </Button>
    );
  } else if (q.status === "unpaid_balance") {
    actions = (
      <>
      {q.balance_claimed_at && proofLink}
      <div className={btnRow}>
        <a href={balanceUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full sm:w-auto")}>
          <MessageCircle size={18} aria-hidden /> {t.common.remind}
        </a>
        <Button
          variant="tonal"
          icon={Check}
          busy={busy === "owner_mark_paid"}
          disabled={busy !== null}
          className="w-full sm:w-auto"
          onClick={() => simple("owner_mark_paid", (u) => (u.warranty_days > 0 ? it.paidToast(u.customer_name) : it.paidToastReceipt(u.customer_name)))}
        >
          {it.paidInFull}
        </Button>
      </div>
      </>
    );
  }

  return (
    <li className="flex flex-col gap-3 border-b border-line py-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[18px] font-bold">{q.customer_name}</span>
            <span className="shrink-0 text-body font-bold tabular-nums">{formatMoney(amount)}</span>
          </p>
          {returning && (
            <span className="mt-0.5 mb-1 self-start rounded-full bg-tint px-2.5 py-0.5 text-small font-bold text-pine">{it.returning}</span>
          )}
          <p className="text-secondary text-sub">{jobAndDay(q, lang)}</p>
          <p className={`text-secondary font-bold ${TONE_CLASS[line.tone]}`}>{line.text}</p>
        </div>
        {showMore && <RoundIconButton label={it.moreFor(q.customer_name)} icon={MoreHorizontal} size={40} onClick={() => setMore(true)} />}
      </div>
      {actions}
      {error && (
        <p className="text-secondary font-medium text-red" role="alert">
          {error}
        </p>
      )}

      {more && (
        <Sheet
          title={q.customer_name}
          onClose={() => {
            setMore(false);
            setConfirmCancel(false);
          }}
        >
          <p className="-mt-2 text-secondary text-sub">
            {formatSgPhoneDisplay(q.customer_phone)}, {q.invoice_number}
            <br />
            {slot}
          </p>
          {confirmCancel ? (
            <>
              <p className="text-base">{it.cancelConfirm(q.customer_name)}</p>
              <Button
                variant="danger"
                busy={busy === "owner_cancel"}
                className="w-full"
                onClick={async () => {
                  const u = await run("owner_cancel");
                  if (u) {
                    setMore(false);
                    onUpdated(u, { message: it.cancelledToast(u.customer_name) });
                  }
                }}
              >
                {it.yesCancel}
              </Button>
              <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setConfirmCancel(false)}>
                {it.keepJob}
              </button>
            </>
          ) : (
            <div className="flex flex-col">
              <a href={`${ctx.previewBase}${q.id}`} target="_blank" rel="noopener noreferrer" className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-body font-medium">
                <Eye size={22} aria-hidden /> {it.customerPage}
              </a>
              <a href={`${ctx.previewBase}${q.id}/invoice`} target="_blank" rel="noopener noreferrer" className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-body font-medium">
                <FileText size={22} aria-hidden /> {it.invoice}
              </a>
              {q.status === "pending" && (
                <button
                  type="button"
                  className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-left text-body font-medium"
                  disabled={busy !== null}
                  onClick={async () => {
                    setMore(false);
                    await lockSlot();
                  }}
                >
                  <Lock size={22} aria-hidden /> {it.paidAnotherWay}
                </button>
              )}
              {cancellable && (
                <button type="button" className="flex min-h-[58px] items-center gap-3.5 text-left text-body font-medium text-red" onClick={() => setConfirmCancel(true)}>
                  <X size={22} aria-hidden /> {it.cancelJob}
                </button>
              )}
            </div>
          )}
          {error && (
            <p className="text-secondary font-medium text-red" role="alert">
              {error}
            </p>
          )}
          {!confirmCancel && (
            <button type="button" className={buttonClass("tonal", "w-full")} onClick={() => setMore(false)}>
              {t.common.close}
            </button>
          )}
        </Sheet>
      )}
    </li>
  );
}
