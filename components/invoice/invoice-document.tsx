import { PayNowQr } from "@/components/customer/paynow-qr";
import { BRAND_NAME } from "@/lib/brand";
import { gstBreakdown, GST_RATE_PERCENT } from "@/lib/gst";
import { formatSGD } from "@/lib/money";
import { formatSgPhoneDisplay } from "@/lib/phone";
import { amountDueCents, depositPaid } from "@/lib/status";
import { formatSgDate } from "@/lib/time";
import type { PublicQuoteView } from "@/lib/types";

/** A4 invoice. Plain "Invoice" unless the contractor is GST-registered, then "Tax Invoice" with GST shown. */
export function InvoiceDocument({ view, nowMs }: { view: PublicQuoteView; nowMs: number }) {
  const { quote: q, merchant: m } = view;
  const isTaxInvoice = m.gst_registered && Boolean(m.gst_reg_no);
  const title = isTaxInvoice ? "Tax Invoice" : "Invoice";
  const gst = gstBreakdown(q.total_cents);

  const paidCents = q.status === "completed" ? q.total_cents : depositPaid(q) ? q.deposit_cents : 0;
  const balanceDue = q.status === "cancelled" ? 0 : q.total_cents - paidCents;
  const dueNow = amountDueCents(q);
  const showQr = dueNow > 0 && Boolean(m.paynow_proxy_type && m.paynow_proxy_value);
  const invoiceDate = q.job_done_at ?? q.created_at;

  return (
    <article className="mx-auto w-full max-w-[210mm] bg-white p-6 text-[14px] leading-relaxed text-slate-900 shadow-sm print:max-w-none print:p-0 print:shadow-none sm:p-10">
      <header className="flex flex-col justify-between gap-6 sm:flex-row print:flex-row">
        <div>
          <p className="text-xl font-bold">{m.company_name}</p>
          {m.uen && <p>UEN: {m.uen}</p>}
          {isTaxInvoice && <p>GST Reg No: {m.gst_reg_no}</p>}
          {m.business_whatsapp && <p>Tel: {formatSgPhoneDisplay(m.business_whatsapp)}</p>}
        </div>
        <div className="sm:text-right print:text-right">
          <h1 className="text-3xl font-bold tracking-tight uppercase">{title}</h1>
          <p>
            No: <strong>{q.invoice_number}</strong>
          </p>
          <p>Date: {formatSgDate(invoiceDate)}</p>
          {q.status === "completed" && <p className="font-bold text-green-700">PAID</p>}
          {q.status === "cancelled" && <p className="font-bold text-red-700">CANCELLED</p>}
        </div>
      </header>

      <section className="mt-8">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Bill to</p>
        <p className="font-semibold">{q.customer_name}</p>
        <p>{formatSgPhoneDisplay(q.customer_phone)}</p>
      </section>

      <table className="mt-6 w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-slate-900 text-left">
            <th className="py-2 pr-2">Description</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-200 align-top">
            <td className="py-3 pr-2">
              <p className="font-medium">{q.service_scope}</p>
              <p className="text-slate-600">Slot: {q.proposed_slot}</p>
            </td>
            <td className="py-3 text-right tabular-nums">{formatSGD(q.total_cents)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-4 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
        <div className="break-inside-avoid">
          {showQr && (
            <div className="w-fit">
              <p className="mb-2 font-semibold">
                {q.status === "pending" || q.status === "deposit_claimed" ? "Deposit due now" : "Balance due"}: {formatSGD(dueNow)} by PayNow
              </p>
              <PayNowQr
                proxyType={m.paynow_proxy_type!}
                proxyValue={m.paynow_proxy_value!}
                amountCents={dueNow}
                merchantName={m.company_name}
                reference={q.invoice_number}
                nowMs={nowMs}
                size={150}
                showCopy={false}
              />
            </div>
          )}
        </div>
        <dl className="w-full max-w-xs space-y-1 tabular-nums sm:ml-auto print:ml-auto">
          {isTaxInvoice && (
            <>
              <div className="flex justify-between">
                <dt>Subtotal (excl. GST)</dt>
                <dd>{formatSGD(gst.netCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>GST {GST_RATE_PERCENT}%</dt>
                <dd>{formatSGD(gst.gstCents)}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between border-t border-slate-300 pt-1 font-bold">
            <dt>Total{isTaxInvoice ? " (incl. GST)" : ""}</dt>
            <dd>{formatSGD(q.total_cents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>{q.status === "completed" ? "Paid" : "Deposit paid"}</dt>
            <dd>{formatSGD(paidCents)}</dd>
          </div>
          <div className="flex justify-between border-t-2 border-slate-900 pt-1 text-base font-bold">
            <dt>Balance due</dt>
            <dd>{formatSGD(balanceDue)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mt-10 border-t border-slate-200 pt-3 text-xs text-slate-500">
        {isTaxInvoice ? `All amounts in SGD and inclusive of ${GST_RATE_PERCENT}% GST.` : "All amounts in SGD."} Payment by PayNow directly to{" "}
        {m.company_name}. Generated with {BRAND_NAME}.
      </footer>
    </article>
  );
}
