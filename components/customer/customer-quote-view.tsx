"use client";

import { CalendarClock, CircleCheck, Download, Hourglass, ImageIcon, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { useState } from "react";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { I18nProvider, useI18n } from "@/components/i18n/provider";
import { BottomBar } from "@/components/ui/bottom-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { canSendProof, MAX_MOVES, recentlyMoved } from "@/lib/customer-slot";
import type { CustomerApi } from "@/lib/customer-types";
import { serverText, type Dict, type Lang } from "@/lib/i18n";
import { clockTime, fullDate } from "@/lib/i18n/dates";
import { balanceCents, formatMoney } from "@/lib/money";
import { dayLabel, holdExpired, quoteSlotText, slotKey, slotLabel, type Slot } from "@/lib/slots";
import { addDaysToDateString, sgDateString } from "@/lib/time";
import type { CustomerAction } from "@/lib/status";
import type { PublicQuoteView } from "@/lib/types";
import { customerAcceptMessage, customerGeneralMessage, tellMovedMessage, tellPaidMessage, waLink } from "@/lib/whatsapp";
import { bookingEvent } from "@/lib/calendar";
import { AddToCalendar, LockedMark } from "./add-to-calendar";
import { PayNowQr } from "./paynow-qr";
import { ProofUpload } from "./proof-upload";
import { SlotPicker } from "./slot-picker";
import { SlotTicket } from "./slot-ticket";
import { WarrantyCard } from "./warranty-card";

/** "Held for you until 3:15pm tomorrow", in Singapore time. */
function heldText(holdUntil: string, now: Date, lang: Lang, c: Dict["customer"]): string {
  const until = new Date(holdUntil);
  const day = sgDateString(until);
  const time = clockTime(until, lang);
  const today = sgDateString(now);
  if (day === today) return c.heldToday(time);
  if (day === addDaysToDateString(today, 1)) return c.heldTomorrow(time);
  return c.heldOn(dayLabel(day, lang), time);
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

function Rows({ rows }: { rows: { label: string; value: string; strong?: boolean; muted?: boolean }[] }) {
  return (
    <dl className="flex flex-col gap-1.5 text-base">
      {rows.map((r) => (
        <div key={r.label} className={`flex justify-between gap-4 ${r.muted ? "text-sub" : ""}`}>
          <dt>{r.label}</dt>
          <dd className={`text-right tabular-nums ${r.strong ? "font-bold" : ""}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Props {
  initialView: PublicQuoteView;
  api: CustomerApi;
  invoiceHref: string;
  landingHref: string;
  /** The .ics route for "Add to calendar"; the demo leaves it out and builds the file in the browser. */
  calendarHref?: string;
  nowMs: number;
}

/**
 * The customer's page (DESIGN-SPEC section 5, "Customer page"), in the quote's language. The switch at
 * the top changes only what this visitor sees: nothing is saved and the quote keeps its language.
 */
export function CustomerQuoteView(props: Props) {
  return (
    <I18nProvider initial={props.initialView.quote.customer_language ?? "en"}>
      <CustomerQuoteBody {...props} />
    </I18nProvider>
  );
}

/**
 * One state per quote status. The "I've paid" tap never locks the slot: only the contractor does that,
 * after checking their bank.
 */
function CustomerQuoteBody({ initialView, api, invoiceHref, landingHref, calendarHref, nowMs }: Props) {
  const [view, setView] = useState(initialView);
  const [busy, setBusy] = useState<CustomerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justActed, setJustActed] = useState<CustomerAction | null>(null);
  /** main: the quote; pick: "Pick another time"; upload: "Send your payment screenshot". */
  const [mode, setMode] = useState<"main" | "pick" | "upload">("main");
  const [notice, setNotice] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);
  /** Set after picking another time here, so "Tell … on WhatsApp" shows straight away. */
  const [justMoved, setJustMoved] = useState(false);
  const { lang, t } = useI18n();
  const c = t.customer;
  const now = new Date(nowMs);

  const { quote: q, merchant: m, availability } = view;
  const company = m.company_name;
  const balance = balanceCents(q.total_cents, q.deposit_cents);
  const hasPayNow = Boolean(m.paynow_proxy_type && m.paynow_proxy_value);
  const slot = quoteSlotText(q, lang);
  const job = t.wa.jobLine(q.service_scope, formatMoney(q.total_cents));

  async function act(action: CustomerAction) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      const res = await api.act(q.id, action);
      if (!res.ok) {
        setError(serverText(t, res.error));
        return;
      }
      setView(res.view);
      setJustActed(action);
      setNotice(null);
      // After "I've paid": offer to send the payment screenshot.
      if ((action === "customer_claim_deposit" || action === "customer_claim_balance") && canSendProof(res.view.quote)) setMode("upload");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError(c.offline);
    } finally {
      setBusy(null);
    }
  }

  async function move(slot: Slot) {
    if (movingKey) return;
    setMovingKey(slotKey(slot));
    setError(null);
    try {
      const res = await api.reslot(q.id, slotKey(slot));
      if (!res.ok) {
        setError(serverText(t, res.error));
        return;
      }
      setView(res.view);
      setMode("main");
      setJustMoved(true);
      setNotice(c.movedTo(slotLabel(slot, lang)));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError(c.offline);
    } finally {
      setMovingKey(null);
    }
  }

  async function sendProof(form: FormData): Promise<string | null> {
    const res = await api.sendProof(q.id, form);
    if (!res.ok) return res.error;
    setView(res.view);
    setMode("main");
    // "Screenshot sent" shows next to the ticket; no second notice at the top.
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    return null;
  }

  function openPicker() {
    setError(null);
    setNotice(null);
    setMode("pick");
    window.scrollTo({ top: 0 });
  }

  const contractorWa = (text: string) => (m.business_whatsapp ? waLink(m.business_whatsapp, text) : null);
  // "Tell [business] on WhatsApp": after "I've paid", and after picking another time. Prefilled in
  // the language the customer is reading; the customer taps send.
  const tellPaid = (kind: "deposit" | "balance") =>
    contractorWa(tellPaidMessage({ kind, amountCents: kind === "deposit" ? q.deposit_cents : balance, invoiceNumber: q.invoice_number, slot }, lang));
  const tellMoved = contractorWa(tellMovedMessage({ invoiceNumber: q.invoice_number, slot }, lang));
  /** Moved here, or within the last day, and (once paid) after paying. */
  const movedLately =
    (justMoved || recentlyMoved(q, now)) && (!q.deposit_claimed_at || !q.moved_at || q.moved_at > q.deposit_claimed_at);
  const acceptWa = contractorWa(customerAcceptMessage({ companyName: company, customerName: q.customer_name, proposedSlot: slot }, lang));
  const generalWa = contractorWa(customerGeneralMessage({ companyName: company, customerName: q.customer_name, invoiceNumber: q.invoice_number }, lang));

  const questions = generalWa ? (
    <a href={generalWa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 self-start text-base font-bold text-pine underline-offset-2 hover:underline">
      <MessageCircle size={20} className="shrink-0" aria-hidden /> {c.questions(company)}
    </a>
  ) : null;
  const tellButton = (href: string | null) => waButton(href, c.tellWa(company));
  const waButton = (href: string | null, label: string, variant: "primary" | "tonal" = "tonal") =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass(variant, "w-full")}>
        <MessageCircle size={20} className="shrink-0" aria-hidden /> {label}
      </a>
    ) : null;
  const invoiceButton = (
    <a href={invoiceHref} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
      <Download size={20} aria-hidden /> {c.invoice}
    </a>
  );
  const warrantyLine =
    m.warranty_days > 0 ? (
      <p className="flex items-center gap-2 text-base">
        <ShieldCheck size={20} className="shrink-0 text-pine" aria-hidden /> {c.warrantyLine(m.warranty_days)}
      </p>
    ) : null;
  const payPanel = (title: string, amount: number) =>
    hasPayNow ? (
      <section className="flex flex-col items-center gap-2.5 rounded-panel bg-mist px-4 py-[18px]" aria-label={c.payByPaynow}>
        <h2 className="text-center text-[18px] font-bold">{title}</h2>
        <PayNowQr
          proxyType={m.paynow_proxy_type!}
          proxyValue={m.paynow_proxy_value!}
          amountCents={amount}
          merchantName={company}
          reference={q.invoice_number}
          nowMs={nowMs}
        />
      </section>
    ) : null;

  const title = (text: string) => <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{text}</h1>;
  const waiting = (sub: string) => (
    <div className="flex flex-col gap-2" role="status">
      <span className="flex size-12 items-center justify-center rounded-full bg-held-light text-amber-ink" aria-hidden>
        <Hourglass size={24} />
      </span>
      {title(c.checkingTitle(company))}
      <p className="text-base text-sub">{sub}</p>
    </div>
  );

  const movable = (q.status === "pending" || q.status === "deposit_claimed") && q.move_count < MAX_MOVES;
  const pickButton = movable ? (
    <button type="button" className={buttonClass("tonal", "w-full")} onClick={openPicker}>
      <CalendarClock size={20} aria-hidden /> {c.pickAnother}
    </button>
  ) : null;
  const expired = holdExpired(q, now);
  const heldStatus = (fallback: string, ended: string) => (expired ? ended : q.hold_until ? heldText(q.hold_until, now, lang, c) : fallback);
  const proofLine = q.proof_uploaded_at ? (
    <p className="flex items-center gap-2 text-base font-bold text-pine">
      <ImageIcon size={20} className="shrink-0" aria-hidden /> {c.proofSent}
    </p>
  ) : null;
  const proofAgain = canSendProof(q) ? (
    <button type="button" className={buttonClass("tonal", "w-full")} onClick={() => setMode("upload")}>
      <ImageIcon size={20} aria-hidden /> {q.proof_uploaded_at ? c.proofAnother : c.proofTitle}
    </button>
  ) : null;
  const pickList =
    availability.openSlots.length > 0 ? (
      <SlotPicker slots={availability.openSlots} onPick={move} busyKey={movingKey} />
    ) : (
      <>
        <p className="text-base text-sub">{c.noOpen(company)}</p>
        {waButton(generalWa, c.messageWa(company))}
      </>
    );

  let body: React.ReactNode;
  let bar: React.ReactNode = null;

  if (mode === "upload" && canSendProof(q)) {
    body = <ProofUpload company={company} send={sendProof} onSkip={() => setMode("main")} />;
  } else if (mode === "pick" && movable) {
    body = (
      <>
        <div className="flex flex-col gap-1.5">
          {title(c.pickTitle)}
          <p className="text-base text-sub">{c.pickSub(company)}</p>
          <p className="text-small text-sub">{c.movesLeft(MAX_MOVES - q.move_count)}</p>
        </div>
        {pickList}
        <button type="button" className="btn btn-ghost w-full" onClick={() => setMode("main")}>
          {c.keepTime}
        </button>
      </>
    );
  } else if (q.status === "pending" && availability.taken) {
    // The hold ran out and someone else now has the time: no QR, no "I've paid", pick another time.
    body = (
      <>
        <div className="flex flex-col gap-2" role="status">
          <span className="flex size-12 items-center justify-center rounded-full bg-held-light text-amber-ink" aria-hidden>
            <CalendarClock size={24} />
          </span>
          {title(c.takenTitle)}
          <p className="text-base text-sub">{c.takenSub}</p>
        </div>
        <p className="text-base text-sub line-through decoration-1">{slot}</p>
        {pickList}
      </>
    );
  } else if (q.status === "pending" && q.deposit_cents > 0) {
    body = (
      <>
        {title(c.hello(q.customer_name))}
        <SlotTicket stripe="held" slot={slot} job={job} status={heldStatus(c.payToLockStatus, c.holdEnded)} />
        {movedLately && tellButton(tellMoved)}
        <Rows
          rows={[
            { label: c.depositNow, value: formatMoney(q.deposit_cents), strong: true },
            { label: c.balanceAfter, value: formatMoney(balance), muted: true },
          ]}
        />
        {payPanel(c.payToLock(formatMoney(q.deposit_cents)), q.deposit_cents)}
        {pickButton}
        {warrantyLine}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_claim_deposit"} disabled={busy !== null} onClick={() => act("customer_claim_deposit")}>
        {c.iPaid(formatMoney(q.deposit_cents))}
      </Button>
    );
  } else if (q.status === "pending") {
    body = (
      <>
        {title(c.hello(q.customer_name))}
        <SlotTicket stripe="held" slot={slot} job={job} status={heldStatus(c.noDepositStatus, c.holdEndedNoDeposit)} />
        {movedLately && tellButton(tellMoved)}
        <Rows rows={[{ label: c.payAfter, value: formatMoney(q.total_cents), strong: true }]} />
        {pickButton}
        {warrantyLine}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_accept"} disabled={busy !== null} onClick={() => act("customer_accept")}>
        {c.confirmSlot}
      </Button>
    );
  } else if (q.status === "deposit_claimed") {
    body = (
      <>
        {waiting(c.checkingSub(company))}
        <SlotTicket stripe="held" slot={slot} job={job} status={c.saidPaidDeposit(formatMoney(q.deposit_cents))} />
        {tellButton(movedLately ? tellMoved : tellPaid("deposit"))}
        {proofLine}
        {proofAgain}
        {pickButton}
      </>
    );
  } else if (q.status === "slot_locked") {
    const accepted = justActed === "customer_accept";
    const calEvent = bookingEvent(q, company, "", c, now); // the page's link is filled in on tap
    body = (
      <>
        <div className="flex flex-col gap-2" role="status">
          <LockedMark />
          {title(accepted ? c.bookedTitle : c.lockedTitle)}
          {accepted && <p className="text-base text-sub">{c.letKnowSub(company)}</p>}
        </div>
        <SlotTicket stripe="lock" slot={slot} job={job} status={q.deposit_cents > 0 ? c.lockedStatus : c.bookedStatus} statusTone="pine" />
        {calEvent && <AddToCalendar event={calEvent} icsHref={calendarHref} />}
        {balance > 0 && <Rows rows={[{ label: c.balanceAfter, value: formatMoney(balance), strong: true }]} />}
        {warrantyLine}
        {accepted ? waButton(acceptWa, c.letKnowWa(company), "primary") : questions}
      </>
    );
  } else if (q.status === "unpaid_balance" && q.balance_claimed_at) {
    body = (
      <>
        {waiting(m.warranty_days > 0 ? c.balanceWaitSub(company) : c.balanceWaitSubReceipt(company))}
        <SlotTicket stripe="lock" slot={slot} job={job} status={c.saidPaidBalance(formatMoney(balance))} statusTone="pine" />
        {tellButton(tellPaid("balance"))}
        {proofLine}
        {proofAgain}
        {invoiceButton}
      </>
    );
  } else if (q.status === "unpaid_balance") {
    body = (
      <>
        {title(c.jobDoneLeft(formatMoney(balance)))}
        <SlotTicket stripe="lock" slot={slot} job={job} status={q.job_done_at ? c.doneOn(fullDate(q.job_done_at, lang)) : c.jobDone} statusTone="pine" />
        <Rows
          rows={[
            ...(q.deposit_cents > 0 ? [{ label: c.depositPaid, value: formatMoney(q.deposit_cents), muted: true }] : []),
            { label: c.balanceNow, value: formatMoney(balance), strong: true },
          ]}
        />
        {payPanel(c.payBalance(formatMoney(balance)), balance)}
        {invoiceButton}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_claim_balance"} disabled={busy !== null} onClick={() => act("customer_claim_balance")}>
        {c.iPaid(formatMoney(balance))}
      </Button>
    );
  } else if (q.status === "completed") {
    const hasWarranty = m.warranty_days > 0 && Boolean(q.warranty_expiry);
    const certRows = [
      { label: c.rowFor, value: q.customer_name },
      { label: c.rowJob, value: q.service_scope },
      { label: c.rowDoneOn, value: fullDate(q.job_done_at, lang) },
      ...(hasWarranty ? [{ label: c.rowWarrantyUntil, value: fullDate(q.warranty_expiry, lang), strong: true }] : []),
      { label: c.rowBy, value: company },
      ...(m.uen ? [{ label: c.rowUen, value: m.uen }] : []),
      ...(q.invoice_number ? [{ label: c.rowInvoice, value: q.invoice_number }] : []),
    ];
    body = (
      <>
        {title(c.paidTitle)}
        {hasWarranty ? (
          <WarrantyCard
            card={{
              title: c.warrantyTitle(m.warranty_days),
              company,
              registered: m.uen_verified ? c.registered : null,
              rows: certRows,
              keep: c.keepPage(company),
              keepImage: c.cardKeep,
              invoice: q.invoice_number,
            }}
          />
        ) : (
          <section className="flex overflow-hidden rounded-panel ring-1 ring-line ring-inset" aria-labelledby="cert-title">
            <span aria-hidden className="w-3 shrink-0 bg-lock" />
            <div className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4">
              <h2 id="cert-title" className="flex items-center gap-2 text-section font-bold">
                <ShieldCheck size={22} className="shrink-0 text-pine" aria-hidden />
                {c.receipt}
              </h2>
              <Rows rows={certRows} />
            </div>
          </section>
        )}
        {m.google_review_url && (
          <a href={m.google_review_url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
            <Star size={20} aria-hidden /> {c.rate(company)}
          </a>
        )}
        {invoiceButton}
        {questions}
      </>
    );
  } else {
    body = (
      <>
        {title(c.cancelledTitle)}
        <p className="text-base text-sub">{c.cancelledSub(company)}</p>
        {waButton(generalWa, c.messageWa(company))}
      </>
    );
  }

  return (
    <div className={`flex flex-col gap-5 ${bar ? "pb-36 lg:pb-0" : ""}`}>
      <LanguageSwitch layout="row" size="sm" label={c.langSwitch} className="self-end" />
      <header className="-mt-1 flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-btn bg-tint text-base font-bold text-pine" aria-hidden>
          {initials(company)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-bold">{company}</span>
          {m.uen_verified ? (
            <span className="flex items-center gap-1.5 text-small font-medium text-pine">
              <ShieldCheck size={15} className="shrink-0" aria-hidden /> {c.registered}
            </span>
          ) : m.uen ? (
            <span className="block text-small text-sub">{c.uen(m.uen)}</span>
          ) : null}
        </span>
      </header>
      {notice && (
        <p className="flex items-center gap-2 rounded-btn bg-tint px-3.5 py-3 text-base font-bold text-pine" role="status">
          <CircleCheck size={20} className="shrink-0" aria-hidden /> {notice}
        </p>
      )}
      {error && (
        <p className="text-secondary font-bold text-red" role="alert">
          {error}
        </p>
      )}
      {body}
      {bar && <BottomBar>{bar}</BottomBar>}
      <footer className="pt-2 text-center text-small text-sub">
        <a href={landingHref} className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          {c.powered}
        </a>
      </footer>
    </div>
  );
}
