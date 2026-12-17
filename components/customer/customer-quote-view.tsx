"use client";

import { CircleCheck, Download, Hourglass, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { useState } from "react";
import { BottomBar } from "@/components/ui/bottom-bar";
import { Button, buttonClass } from "@/components/ui/button";
import type { CustomerActionFn } from "@/lib/customer-types";
import { balanceCents, formatMoney } from "@/lib/money";
import { quoteSlotText } from "@/lib/slots";
import type { CustomerAction } from "@/lib/status";
import { formatSgDate } from "@/lib/time";
import type { PublicQuoteView } from "@/lib/types";
import { customerAcceptMessage, customerPaidMessage, waLink } from "@/lib/whatsapp";
import { PayNowQr } from "./paynow-qr";
import { SlotTicket } from "./slot-ticket";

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
          <dd className={`text-right ${r.strong ? "font-bold" : ""}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The customer's page (DESIGN-SPEC section 5, "Customer page"). One state per quote status. The
 * "I've paid" tap never locks the slot: only the contractor does that, after checking their bank.
 */
export function CustomerQuoteView({
  initialView,
  onAction,
  invoiceHref,
  landingHref,
  nowMs,
}: {
  initialView: PublicQuoteView;
  onAction: CustomerActionFn;
  invoiceHref: string;
  landingHref: string;
  nowMs: number;
}) {
  const [view, setView] = useState(initialView);
  const [busy, setBusy] = useState<CustomerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justActed, setJustActed] = useState<CustomerAction | null>(null);

  const { quote: q, merchant: m } = view;
  const company = m.company_name;
  const balance = balanceCents(q.total_cents, q.deposit_cents);
  const hasPayNow = Boolean(m.paynow_proxy_type && m.paynow_proxy_value);
  const slot = quoteSlotText(q);
  const job = `${q.service_scope}: ${formatMoney(q.total_cents)}`;

  async function act(action: CustomerAction) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      const res = await onAction(q.id, action);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setView(res.view);
      setJustActed(action);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Could not connect. Please check your internet and try again.");
    } finally {
      setBusy(null);
    }
  }

  const contractorWa = (text: string) => (m.business_whatsapp ? waLink(m.business_whatsapp, text) : null);
  const paidWa = (kind: "deposit" | "balance") =>
    contractorWa(
      customerPaidMessage({
        companyName: company,
        customerName: q.customer_name,
        amountCents: kind === "deposit" ? q.deposit_cents : balance,
        invoiceNumber: q.invoice_number,
        kind,
      }),
    );
  const acceptWa = contractorWa(customerAcceptMessage({ companyName: company, customerName: q.customer_name, proposedSlot: slot }));
  const generalWa = contractorWa(`Hi ${company}, this is ${q.customer_name} about quote ${q.invoice_number ?? ""}.`.replace(" .", "."));

  const questions = generalWa ? (
    <a href={generalWa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 self-start text-base font-bold text-pine underline-offset-2 hover:underline">
      <MessageCircle size={20} aria-hidden /> Questions? WhatsApp {company}
    </a>
  ) : null;
  const waButton = (href: string | null, label: string, variant: "primary" | "tonal" = "tonal") =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass(variant, "w-full")}>
        <MessageCircle size={20} aria-hidden /> {label}
      </a>
    ) : null;
  const invoiceButton = (
    <a href={invoiceHref} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
      <Download size={20} aria-hidden /> Download invoice
    </a>
  );
  const warrantyLine =
    m.warranty_days > 0 ? (
      <p className="flex items-center gap-2 text-base">
        <ShieldCheck size={20} className="shrink-0 text-pine" aria-hidden /> {m.warranty_days}-day warranty after the job
      </p>
    ) : null;
  const payPanel = (title: string, amount: number) =>
    hasPayNow ? (
      <section className="flex flex-col items-center gap-2.5 rounded-panel bg-mist px-4 py-[18px]" aria-label="Pay by PayNow">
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
      {title(`Thanks! ${company} is checking your payment`)}
      <p className="text-base text-sub">{sub}</p>
    </div>
  );

  let body: React.ReactNode;
  let bar: React.ReactNode = null;

  if (q.status === "pending" && q.deposit_cents > 0) {
    body = (
      <>
        {title(`Hi ${q.customer_name}, here is your quote`)}
        <SlotTicket stripe="held" slot={slot} job={job} status="Pay the deposit to lock this slot" />
        <Rows
          rows={[
            { label: "Deposit now", value: formatMoney(q.deposit_cents), strong: true },
            { label: "Balance after the job", value: formatMoney(balance), muted: true },
          ]}
        />
        {payPanel(`Pay ${formatMoney(q.deposit_cents)} to lock your slot`, q.deposit_cents)}
        {warrantyLine}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_claim_deposit"} disabled={busy !== null} onClick={() => act("customer_claim_deposit")}>
        I&apos;ve paid {formatMoney(q.deposit_cents)}
      </Button>
    );
  } else if (q.status === "pending") {
    body = (
      <>
        {title(`Hi ${q.customer_name}, here is your quote`)}
        <SlotTicket stripe="held" slot={slot} job={job} status="No deposit needed. Confirm to book this slot." />
        <Rows rows={[{ label: "Pay after the job", value: formatMoney(q.total_cents), strong: true }]} />
        {warrantyLine}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_accept"} disabled={busy !== null} onClick={() => act("customer_accept")}>
        Confirm this slot
      </Button>
    );
  } else if (q.status === "deposit_claimed") {
    body = (
      <>
        {waiting(`Your slot stays held while they check. ${company} will message you on WhatsApp once it is confirmed.`)}
        <SlotTicket stripe="held" slot={slot} job={job} status={`You said you paid the ${formatMoney(q.deposit_cents)} deposit`} />
        {waButton(paidWa("deposit"), `Message ${company} on WhatsApp`)}
      </>
    );
  } else if (q.status === "slot_locked") {
    const accepted = justActed === "customer_accept";
    body = (
      <>
        <div className="flex flex-col gap-2" role="status">
          <span className="flex size-12 items-center justify-center rounded-full bg-tint text-pine" aria-hidden>
            <CircleCheck size={26} />
          </span>
          {title(accepted ? "You're booked. See you then!" : "Your slot is locked")}
          {accepted && <p className="text-base text-sub">Let {company} know you confirmed, so they can plan the day.</p>}
        </div>
        <SlotTicket stripe="lock" slot={slot} job={job} status={q.deposit_cents > 0 ? "Deposit received, slot locked" : "Booked"} statusTone="pine" />
        {balance > 0 && <Rows rows={[{ label: "Balance after the job", value: formatMoney(balance), strong: true }]} />}
        {warrantyLine}
        {accepted ? waButton(acceptWa, `Let ${company} know on WhatsApp`, "primary") : questions}
      </>
    );
  } else if (q.status === "unpaid_balance" && q.balance_claimed_at) {
    body = (
      <>
        {waiting(`Your warranty card appears on this page once they confirm it. ${company} will message you on WhatsApp if anything is missing.`)}
        <SlotTicket stripe="lock" slot={slot} job={job} status={`You said you paid the ${formatMoney(balance)} balance`} statusTone="pine" />
        {waButton(paidWa("balance"), `Message ${company} on WhatsApp`)}
        {invoiceButton}
      </>
    );
  } else if (q.status === "unpaid_balance") {
    body = (
      <>
        {title(`Job done. ${formatMoney(balance)} left to pay`)}
        <SlotTicket stripe="lock" slot={slot} job={job} status={q.job_done_at ? `Done on ${formatSgDate(q.job_done_at)}` : "Job done"} statusTone="pine" />
        <Rows
          rows={[
            ...(q.deposit_cents > 0 ? [{ label: "Deposit paid", value: formatMoney(q.deposit_cents), muted: true }] : []),
            { label: "Balance now", value: formatMoney(balance), strong: true },
          ]}
        />
        {payPanel(`Pay the ${formatMoney(balance)} balance`, balance)}
        {invoiceButton}
        {questions}
      </>
    );
    bar = (
      <Button variant="primary" className="w-full" busy={busy === "customer_claim_balance"} disabled={busy !== null} onClick={() => act("customer_claim_balance")}>
        I&apos;ve paid {formatMoney(balance)}
      </Button>
    );
  } else if (q.status === "completed") {
    const hasWarranty = m.warranty_days > 0 && q.warranty_expiry;
    body = (
      <>
        {title("Paid in full. Thank you!")}
        <section className="flex overflow-hidden rounded-panel ring-1 ring-line ring-inset" aria-labelledby="cert-title">
          <span aria-hidden className="w-3 shrink-0 bg-lock" />
          <div className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4">
            <h2 id="cert-title" className="flex items-center gap-2 text-section font-bold">
              <ShieldCheck size={22} className="shrink-0 text-pine" aria-hidden />
              {hasWarranty ? `${m.warranty_days}-day warranty` : "Receipt"}
            </h2>
            <Rows
              rows={[
                { label: "For", value: q.customer_name },
                { label: "Job", value: q.service_scope },
                { label: "Done on", value: formatSgDate(q.job_done_at) },
                ...(hasWarranty ? [{ label: "Warranty until", value: formatSgDate(q.warranty_expiry), strong: true }] : []),
                { label: "By", value: company },
                ...(m.uen ? [{ label: "UEN", value: m.uen }] : []),
                ...(q.invoice_number ? [{ label: "Invoice", value: q.invoice_number }] : []),
              ]}
            />
            {hasWarranty && <p className="text-secondary text-sub">Keep this page. If anything goes wrong before then, message {company}.</p>}
          </div>
        </section>
        {m.google_review_url && (
          <a href={m.google_review_url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
            <Star size={20} aria-hidden /> Rate {company} on Google
          </a>
        )}
        {invoiceButton}
        {questions}
      </>
    );
  } else {
    body = (
      <>
        {title("This quote was cancelled")}
        <p className="text-base text-sub">Please contact {company} if you still need the service.</p>
        {waButton(generalWa, `Message ${company} on WhatsApp`)}
      </>
    );
  }

  return (
    <div className={`flex flex-col gap-5 ${bar ? "pb-36 lg:pb-0" : ""}`}>
      <header className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-btn bg-tint text-base font-bold text-pine" aria-hidden>
          {initials(company)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-bold">{company}</span>
          {m.uen_verified ? (
            <span className="flex items-center gap-1.5 text-small font-medium text-pine">
              <ShieldCheck size={15} className="shrink-0" aria-hidden /> Registered business in Singapore
            </span>
          ) : m.uen ? (
            <span className="block text-small text-sub">UEN {m.uen}</span>
          ) : null}
        </span>
      </header>
      {error && (
        <p className="text-secondary font-bold text-red" role="alert">
          {error}
        </p>
      )}
      {body}
      {bar && <BottomBar>{bar}</BottomBar>}
      <footer className="pt-2 text-center text-small text-sub">
        <a href={landingHref} className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          Powered by SlotLock SG
        </a>
      </footer>
    </div>
  );
}
