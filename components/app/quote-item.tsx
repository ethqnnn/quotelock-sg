"use client";

import { Check, Eye, FileText, Lock, MessageCircle, MoreHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { RoundIconButton } from "@/components/ui/round-icon-button";
import { Sheet } from "@/components/ui/sheet";
import type { ToastData } from "@/components/ui/toast";
import type { DashboardActions } from "@/lib/dashboard-types";
import { balanceCents, formatMoney } from "@/lib/money";
import { formatSgPhoneDisplay } from "@/lib/phone";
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
}

/** "3 × Chemical wash, Thu 17 Dec": job and day, or the old free-text slot. */
export function jobAndDay(q: Quote): string {
  const s = quoteSlot(q);
  return `${q.service_scope}, ${s ? dayLabel(s.date) : q.proposed_slot}`;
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
}: {
  quote: Quote;
  ctx: QuoteContext;
  onUpdated: (q: Quote, toast?: ToastData) => void;
  prominent?: boolean;
  showMore?: boolean;
}) {
  const [busy, setBusy] = useState<OwnerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const now = new Date(ctx.nowMs);
  const line = statusLine(q, now, ctx.offsetMs ?? 0);
  const link = `${ctx.linkBase}${q.id}`;
  const balance = balanceCents(q.total_cents, q.deposit_cents);
  const slot = quoteSlotText(q);
  const amount = q.status === "unpaid_balance" ? balance : q.total_cents;

  async function run(action: OwnerAction): Promise<Quote | null> {
    if (busy) return null;
    setBusy(action);
    setError(null);
    try {
      const res = await ctx.actions.ownerAction(q.id, action);
      if (!res.ok) {
        setError(res.error);
        return null;
      }
      return res.quote;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function lockSlot() {
    const updated = await run("owner_confirm_deposit");
    if (!updated) return;
    // SlotLock cannot message customers itself: open WhatsApp with the confirmation ready to send.
    const url = waLink(q.customer_phone, slotLockedMessage({ customerName: q.customer_name, companyName: ctx.companyName, slot, depositCents: q.deposit_cents, link }));
    openWhatsApp(url);
    onUpdated(updated, { message: `Slot locked for ${q.customer_name}. Send them the confirmation.`, actionLabel: "WhatsApp", onAction: () => openWhatsApp(url) });
  }

  async function notReceived() {
    const updated = await run("owner_reject_deposit");
    if (!updated) return;
    const url = waLink(q.customer_phone, depositNotReceivedMessage({ customerName: q.customer_name, depositCents: q.deposit_cents, link }));
    openWhatsApp(url);
    onUpdated(updated, { message: `Marked as not received. Let ${q.customer_name} know.`, actionLabel: "WhatsApp", onAction: () => openWhatsApp(url) });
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
    chaseMessage(q.chase_count, { customerName: q.customer_name, companyName: ctx.companyName, serviceScope: q.service_scope, proposedSlot: slot, link }),
  );
  const balanceUrl = waLink(
    q.customer_phone,
    balanceChaseMessage({ customerName: q.customer_name, companyName: ctx.companyName, totalCents: q.total_cents, depositCents: q.deposit_cents, link }),
  );
  const chaseLabel = q.chase_count === 0 ? "Send a reminder" : q.chase_count === 1 ? "Send another reminder" : "Send a final follow-up";
  const cancellable = q.status === "pending" || q.status === "deposit_claimed" || q.status === "slot_locked";
  const btnRow = "flex flex-col gap-2 sm:flex-row sm:flex-wrap";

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
        <p className="text-secondary text-sub">Check your bank app first: {formatMoney(q.deposit_cents)} from {q.customer_name}.</p>
        <div className={btnRow}>
          <Button
            variant={prominent ? "primary" : "tonal"}
            icon={Lock}
            busy={busy === "owner_confirm_deposit"}
            disabled={busy !== null}
            className={prominent ? "min-h-13 w-full sm:w-auto" : "w-full sm:w-auto"}
            onClick={lockSlot}
          >
            I got it, lock the slot
          </Button>
          <Button variant="ghost" busy={busy === "owner_reject_deposit"} disabled={busy !== null} className="w-full sm:w-auto" onClick={notReceived}>
            Not received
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
              ? `Job done. ${formatMoney(balanceCents(u.total_cents, u.deposit_cents))} to collect from ${u.customer_name}.`
              : `Job done and paid. ${u.customer_name}'s warranty card is ready.`,
          )
        }
      >
        Mark job done
      </Button>
    );
  } else if (q.status === "unpaid_balance") {
    actions = (
      <div className={btnRow}>
        <a href={balanceUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full sm:w-auto")}>
          <MessageCircle size={18} aria-hidden /> Remind
        </a>
        <Button
          variant="tonal"
          icon={Check}
          busy={busy === "owner_mark_paid"}
          disabled={busy !== null}
          className="w-full sm:w-auto"
          onClick={() => simple("owner_mark_paid", (u) => `Paid in full. ${u.customer_name}'s warranty card is ready.`)}
        >
          Paid in full
        </Button>
      </div>
    );
  }

  return (
    <li className="flex flex-col gap-3 border-b border-line py-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[18px] font-bold">{q.customer_name}</span>
            <span className="shrink-0 text-body font-bold">{formatMoney(amount)}</span>
          </p>
          <p className="text-secondary text-sub">{jobAndDay(q)}</p>
          <p className={`text-secondary font-bold ${TONE_CLASS[line.tone]}`}>{line.text}</p>
        </div>
        {showMore && <RoundIconButton label={`More for ${q.customer_name}`} icon={MoreHorizontal} size={40} onClick={() => setMore(true)} />}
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
              <p className="text-base">Cancel the job for {q.customer_name}? This cannot be undone. Their quote page will say it was cancelled.</p>
              <Button
                variant="danger"
                busy={busy === "owner_cancel"}
                className="w-full"
                onClick={async () => {
                  const u = await run("owner_cancel");
                  if (u) {
                    setMore(false);
                    onUpdated(u, { message: `Job for ${u.customer_name} cancelled.` });
                  }
                }}
              >
                Yes, cancel the job
              </Button>
              <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setConfirmCancel(false)}>
                Keep the job
              </button>
            </>
          ) : (
            <div className="flex flex-col">
              <a href={`${ctx.previewBase}${q.id}`} target="_blank" rel="noopener noreferrer" className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-body font-medium">
                <Eye size={22} aria-hidden /> See the customer&apos;s page
              </a>
              <a href={`${ctx.previewBase}${q.id}/invoice`} target="_blank" rel="noopener noreferrer" className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-body font-medium">
                <FileText size={22} aria-hidden /> Invoice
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
                  <Lock size={22} aria-hidden /> Paid another way? Lock the slot
                </button>
              )}
              {cancellable && (
                <button type="button" className="flex min-h-[58px] items-center gap-3.5 text-left text-body font-medium text-red" onClick={() => setConfirmCancel(true)}>
                  <X size={22} aria-hidden /> Cancel this job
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
              Close
            </button>
          )}
        </Sheet>
      )}
    </li>
  );
}
