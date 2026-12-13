"use client";

import { BadgeCheck, CalendarCheck, CircleCheck, Download, Info, LoaderCircle, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { useState } from "react";
import type { CustomerActionFn } from "@/lib/customer-types";
import { balanceCents, formatSGD } from "@/lib/money";
import type { CustomerAction } from "@/lib/status";
import { formatSgDate } from "@/lib/time";
import type { PublicQuoteView } from "@/lib/types";
import { customerAcceptMessage, customerPaidMessage, waLink } from "@/lib/whatsapp";
import { PayNowQr } from "./paynow-qr";

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`text-right ${strong ? "font-bold text-slate-900" : "text-slate-900"}`}>{value}</dd>
    </div>
  );
}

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
  const balance = balanceCents(q.total_cents, q.deposit_cents);
  const hasPayNow = Boolean(m.paynow_proxy_type && m.paynow_proxy_value);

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
  const depositWa = contractorWa(
    customerPaidMessage({ companyName: m.company_name, customerName: q.customer_name, amountCents: q.deposit_cents, invoiceNumber: q.invoice_number, kind: "deposit" }),
  );
  const balanceWa = contractorWa(
    customerPaidMessage({ companyName: m.company_name, customerName: q.customer_name, amountCents: balance, invoiceNumber: q.invoice_number, kind: "balance" }),
  );
  const acceptWa = contractorWa(customerAcceptMessage({ companyName: m.company_name, customerName: q.customer_name, proposedSlot: q.proposed_slot }));
  const generalWa = contractorWa(`Hi ${m.company_name}, this is ${q.customer_name} about quote ${q.invoice_number ?? ""}.`);

  const waButton = (href: string | null, label: string) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-wa w-full">
        <MessageCircle size={18} aria-hidden /> {label}
      </a>
    ) : null;

  const merchantHeader = (
    <header className="text-center">
      <h1 className="text-xl font-bold">{m.company_name}</h1>
      {m.uen && (
        <p className="mt-1 inline-flex items-center gap-1 text-sm">
          {m.uen_verified ? (
            <>
              <BadgeCheck size={16} className="text-pay-600" aria-hidden />
              <span className="text-slate-700">
                UEN {m.uen} · <span className="font-semibold text-pay-600">Verified with ACRA</span>
              </span>
            </>
          ) : (
            <span className="text-slate-500">UEN {m.uen} (UEN provided by merchant)</span>
          )}
        </p>
      )}
    </header>
  );

  const details = (
    <dl className="divide-y divide-slate-100 text-[15px]">
      <Row label="For" value={q.customer_name} />
      <Row label="Service" value={q.service_scope} />
      <Row label="Slot" value={q.proposed_slot} />
      <Row label="Total" value={formatSGD(q.total_cents)} strong />
      {q.deposit_cents > 0 && <Row label="Deposit to lock slot" value={formatSGD(q.deposit_cents)} />}
      {q.invoice_number && <Row label="Ref" value={q.invoice_number} />}
    </dl>
  );

  let body: React.ReactNode;

  if (q.status === "pending") {
    body = (
      <>
        <section className="card">{details}</section>
        {q.deposit_cents > 0 ? (
          <section className="card space-y-4" aria-labelledby="pay-title">
            <h2 id="pay-title" className="text-center text-lg font-bold">
              Pay {formatSGD(q.deposit_cents)} deposit to lock your slot
            </h2>
            {hasPayNow && (
              <PayNowQr
                proxyType={m.paynow_proxy_type!}
                proxyValue={m.paynow_proxy_value!}
                amountCents={q.deposit_cents}
                merchantName={m.company_name}
                reference={q.invoice_number}
                nowMs={nowMs}
              />
            )}
            <p className="flex gap-2 text-sm text-slate-600">
              <Info size={18} className="shrink-0" aria-hidden />
              Your deposit goes straight to {m.company_name}&apos;s bank account by PayNow. The balance of {formatSGD(balance)} is paid after
              the job.
            </p>
            <button type="button" className="btn btn-pay min-h-14 w-full text-lg" disabled={busy !== null} onClick={() => act("customer_claim_deposit")}>
              {busy ? <LoaderCircle className="animate-spin" size={22} aria-hidden /> : <CircleCheck size={22} aria-hidden />}
              I Have PayNow&apos;d
            </button>
          </section>
        ) : (
          <section className="card space-y-3">
            <p className="text-center text-slate-700">No deposit needed. Tap below to confirm your slot.</p>
            <button type="button" className="btn btn-pay min-h-14 w-full text-lg" disabled={busy !== null} onClick={() => act("customer_accept")}>
              {busy ? <LoaderCircle className="animate-spin" size={22} aria-hidden /> : <CircleCheck size={22} aria-hidden />}
              Accept Quote
            </button>
          </section>
        )}
      </>
    );
  } else if (q.status === "deposit_claimed") {
    body = (
      <>
        <section className="card space-y-3 text-center" role="status">
          <CircleCheck className="mx-auto text-pay-600" size={40} aria-hidden />
          <h2 className="text-lg font-bold">Thanks. {m.company_name} will confirm your slot shortly.</h2>
          <p className="text-sm text-slate-600">They will check that your {formatSGD(q.deposit_cents)} PayNow transfer has arrived.</p>
          {waButton(depositWa, `Message ${m.company_name} on WhatsApp`)}
        </section>
        <section className="card">{details}</section>
      </>
    );
  } else if (q.status === "slot_locked") {
    body = (
      <>
        <section className="card space-y-3 text-center" role="status">
          <CalendarCheck className="mx-auto text-brand-600" size={40} aria-hidden />
          <h2 className="text-lg font-bold">Your slot is locked</h2>
          <p className="text-slate-700">{q.proposed_slot}</p>
          {justActed === "customer_accept" && waButton(acceptWa, `Let ${m.company_name} know on WhatsApp`)}
          {balance > 0 && <p className="text-sm text-slate-600">Balance of {formatSGD(balance)} is payable after the job.</p>}
        </section>
        <section className="card">{details}</section>
        {waButton(generalWa, `Message ${m.company_name}`)}
      </>
    );
  } else if (q.status === "unpaid_balance") {
    const claimed = Boolean(q.balance_claimed_at);
    body = (
      <>
        {claimed ? (
          <section className="card space-y-3 text-center" role="status">
            <CircleCheck className="mx-auto text-pay-600" size={40} aria-hidden />
            <h2 className="text-lg font-bold">Thanks. {m.company_name} will confirm your payment shortly.</h2>
            <p className="text-sm text-slate-600">Your warranty card will appear on this page once confirmed.</p>
            {waButton(balanceWa, `Message ${m.company_name} on WhatsApp`)}
          </section>
        ) : (
          <section className="card space-y-4" aria-labelledby="balance-title">
            <h2 id="balance-title" className="text-center text-lg font-bold">
              Job done. Remaining balance: {formatSGD(balance)}
            </h2>
            {hasPayNow && (
              <PayNowQr
                proxyType={m.paynow_proxy_type!}
                proxyValue={m.paynow_proxy_value!}
                amountCents={balance}
                merchantName={m.company_name}
                reference={q.invoice_number}
                nowMs={nowMs}
              />
            )}
            <button type="button" className="btn btn-pay min-h-14 w-full text-lg" disabled={busy !== null} onClick={() => act("customer_claim_balance")}>
              {busy ? <LoaderCircle className="animate-spin" size={22} aria-hidden /> : <CircleCheck size={22} aria-hidden />}
              I Have Paid Remaining Balance
            </button>
          </section>
        )}
        <a href={invoiceHref} target="_blank" rel="noopener noreferrer" className="btn btn-outline w-full">
          <Download size={18} aria-hidden /> Download Invoice
        </a>
        <section className="card">{details}</section>
      </>
    );
  } else if (q.status === "completed") {
    body = (
      <>
        <section className="overflow-hidden rounded-2xl border-2 border-pay-500 bg-white shadow-sm" aria-labelledby="warranty-title">
          <div className="bg-pay-500 px-4 py-3 text-center text-white">
            <ShieldCheck className="mx-auto" size={32} aria-hidden />
            <h2 id="warranty-title" className="mt-1 text-lg font-bold">
              {m.warranty_days}-Day Digital Warranty Certificate
            </h2>
          </div>
          <dl className="divide-y divide-slate-100 px-4 py-2 text-[15px]">
            <Row label="Issued to" value={q.customer_name} />
            <Row label="Service" value={q.service_scope} />
            <Row label="Service date" value={formatSgDate(q.job_done_at)} />
            <Row label="Warranty valid until" value={formatSgDate(q.warranty_expiry)} strong />
            <Row label="Provided by" value={m.company_name} />
            {m.uen && <Row label="UEN" value={m.uen} />}
            {q.invoice_number && <Row label="Invoice" value={q.invoice_number} />}
            <Row label="Status" value={<span className="font-semibold text-pay-600">Paid in full</span>} />
          </dl>
          <p className="px-4 pb-4 text-sm text-slate-600">Keep this page. If anything goes wrong within the warranty period, message {m.company_name}.</p>
        </section>
        {m.google_review_url && (
          <a href={m.google_review_url} target="_blank" rel="noopener noreferrer" className="btn min-h-14 w-full bg-amber-400 text-lg text-amber-950 hover:bg-amber-300">
            <Star size={22} aria-hidden /> Rate Our Service on Google (10 Seconds)
          </a>
        )}
        <a href={invoiceHref} target="_blank" rel="noopener noreferrer" className="btn btn-outline w-full">
          <Download size={18} aria-hidden /> Download Invoice
        </a>
        {waButton(generalWa, `Message ${m.company_name}`)}
      </>
    );
  } else {
    body = (
      <section className="card space-y-3 text-center">
        <h2 className="text-lg font-bold">This quote has been cancelled</h2>
        <p className="text-sm text-slate-600">Please contact {m.company_name} if you still need the service.</p>
        {waButton(generalWa, `Message ${m.company_name}`)}
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {merchantHeader}
      {error && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      {body}
      <footer className="pt-4 pb-2 text-center text-xs text-slate-500">
        <a href={landingHref} className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          Powered by QuoteLock SG
        </a>
      </footer>
    </div>
  );
}
