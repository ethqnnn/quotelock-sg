import { Lock } from "lucide-react";
import { Mark } from "@/components/brand/mark";
import { balanceCents, formatSGD } from "@/lib/money";
import { quoteMessage } from "@/lib/whatsapp";

export interface PreviewData {
  customerName: string;
  companyName: string;
  serviceScope: string;
  proposedSlot: string;
  totalCents: number | null;
  depositCents: number;
}

/**
 * What the customer will see: the WhatsApp message (exact text that will be sent) and the top of their
 * quote page. Blank fields show as soft placeholders, so the preview is useful from the first tap.
 */
export function QuotePreview({ data, linkBase }: { data: PreviewData; linkBase: string }) {
  const company = data.companyName.trim() || "Your business";
  const message = quoteMessage({
    customerName: data.customerName.trim() || "there",
    companyName: company,
    serviceScope: data.serviceScope.trim() || "your job",
    proposedSlot: data.proposedSlot.trim() || "to be confirmed",
    totalCents: data.totalCents ?? 0,
    depositCents: data.depositCents,
    link: `${linkBase}…`,
  });
  const total = data.totalCents ?? 0;
  const balance = balanceCents(total, data.depositCents);

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">WhatsApp message</p>
        <div className="rounded-card bg-[#E9E3D8] p-3">
          <div className="ml-6 rounded-md rounded-tr-sm bg-[#D9FDD3] p-3 text-[13px] leading-snug whitespace-pre-wrap text-[#111B21] shadow-sm">
            {message}
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">Their quote page</p>
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="bg-ink px-4 py-3 text-paper">
            <p className="truncate font-display text-base font-extrabold">{company}</p>
            <p className="text-xs text-paper/75">Quote for {data.customerName.trim() || "your customer"}</p>
          </div>
          <dl className="space-y-1.5 px-4 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Service</dt>
              <dd className="text-right font-medium text-ink">{data.serviceScope.trim() || "–"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Slot</dt>
              <dd className="text-right font-medium text-ink">{data.proposedSlot.trim() || "–"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-line pt-1.5">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-display font-extrabold text-ink tabular-nums">{formatSGD(total)}</dd>
            </div>
          </dl>
          <div className="px-4 pb-4">
            <div className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-accent px-3 text-center text-sm font-bold text-ink" aria-hidden>
              <Lock size={16} />
              {data.depositCents > 0 ? `Pay ${formatSGD(data.depositCents)} deposit to lock your slot` : "Accept and lock your slot"}
            </div>
            {data.depositCents > 0 && balance > 0 && (
              <p className="mt-2 text-center text-xs text-ink-soft">Balance {formatSGD(balance)} after the job</p>
            )}
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-soft">
              <Mark size={14} /> Paid by PayNow straight to {company}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
