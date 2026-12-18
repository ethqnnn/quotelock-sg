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

  const initials = m.company_name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .slice(0, 2)
    .map((w) => Array.from(w)[0].toUpperCase())
    .join("");

  return (
    <article className="mx-auto w-full max-w-[210mm] bg-surface p-6 text-[14px] leading-relaxed text-ink shadow-[0_1px_2px_rgba(23,35,33,0.06),0_8px_24px_rgba(23,35,33,0.08)] sm:rounded-panel print:max-w-none print:rounded-none print:p-0 print:shadow-none sm:p-10">
      <header className="flex flex-col justify-between gap-6 sm:flex-row print:flex-row">
        <div className="flex items-start gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-btn bg-tint text-base font-bold text-pine print:border print:border-line" aria-hidden>
            {initials}
          </span>
          <div>
            <p className="text-[20px] leading-tight font-bold">{m.company_name}</p>
            <div className="mt-1 text-sub">
              {m.uen && <p>UEN {m.uen}</p>}
              {isTaxInvoice && <p>GST Reg No {m.gst_reg_no}</p>}
              {m.business_whatsapp && <p>Tel {formatSgPhoneDisplay(m.business_whatsapp)}</p>}
            </div>
          </div>
        </div>
        <div className="sm:text-right print:text-right">
          <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em]">{title}</h1>
          <dl className="mt-1 grid grid-cols-[auto_auto] justify-start gap-x-3 text-sub sm:justify-end print:justify-end">
            <dt>No.</dt>
            <dd className="font-bold text-ink">{q.invoice_number}</dd>
            <dt>Date</dt>
            <dd className="text-ink">{formatSgDate(invoiceDate)}</dd>
          </dl>
          {q.status === "completed" && (
            <p className="mt-2 inline-block rounded-full bg-tint px-3 py-0.5 text-small font-bold tracking-[0.06em] text-pine print:border print:border-pine">PAID</p>
          )}
          {q.status === "cancelled" && (
            <p className="mt-2 inline-block rounded-full bg-red-tint px-3 py-0.5 text-small font-bold tracking-[0.06em] text-red print:border print:border-red">CANCELLED</p>
          )}
        </div>
      </header>

      <section className="mt-8">
        <p className="text-small font-bold tracking-[0.06em] text-sub uppercase">Bill to</p>
        <p className="font-bold">{q.customer_name}</p>
        <p className="text-sub">{formatSgPhoneDisplay(q.customer_phone)}</p>
      </section>

      <table className="mt-6 w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-ink text-left">
            <th className="py-2 pr-2 font-bold">Description</th>
            <th className="py-2 text-right font-bold">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-line align-top">
            <td className="py-3 pr-2">
              <p className="font-bold">{q.service_scope}</p>
              <p className="text-sub">Slot: {q.proposed_slot}</p>
            </td>
            <td className="py-3 text-right tabular-nums">{formatSGD(q.total_cents)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-4 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
        <div className="break-inside-avoid">
          {showQr && (
            <div className="w-fit rounded-panel bg-mist p-4 print:border print:border-line print:bg-surface">
              <p className="mb-2 font-bold">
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
          <div className={`flex justify-between font-bold ${isTaxInvoice ? "border-t border-line pt-1" : ""}`}>
            <dt>Total{isTaxInvoice ? " (incl. GST)" : ""}</dt>
            <dd>{formatSGD(q.total_cents)}</dd>
          </div>
          <div className="flex justify-between text-sub">
            <dt>{q.status === "completed" ? "Paid" : "Deposit paid"}</dt>
            <dd>{formatSGD(paidCents)}</dd>
          </div>
          <div className="flex justify-between border-t-2 border-ink pt-1 text-[16px] font-bold">
            <dt>Balance due</dt>
            <dd>{formatSGD(balanceDue)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-small text-sub">
        <span>
          {isTaxInvoice ? `All amounts in SGD and inclusive of ${GST_RATE_PERCENT}% GST.` : "All amounts in SGD."} Payment by PayNow directly to{" "}
          {m.company_name}.
        </span>
        <span>Made with {BRAND_NAME}</span>
      </footer>
    </article>
  );
}
