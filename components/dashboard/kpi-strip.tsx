import { formatSGD } from "@/lib/money";
import type { Kpis } from "@/lib/pipeline";

export function KpiStrip({ kpis }: { kpis: Kpis }) {
  const items = [
    {
      label: "Money Left on the Table",
      hint: "Unanswered quotes older than 24h",
      value: kpis.moneyLeftCents,
      tone: kpis.moneyLeftCents > 0 ? "text-amber-700" : "text-slate-900",
    },
    {
      label: "Unpaid Balances Owed",
      hint: "Jobs done, balance not paid",
      value: kpis.unpaidCents,
      tone: kpis.unpaidCents > 0 ? "text-red-700" : "text-slate-900",
    },
    {
      label: "Locked and Collected",
      hint: "Deposits confirmed and jobs paid",
      value: kpis.lockedCollectedCents,
      tone: "text-pay-600",
    },
  ];
  return (
    <section aria-label="Key numbers" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="card flex items-center justify-between gap-3 py-3 sm:block">
          <div>
            <p className="text-sm font-semibold text-slate-700">{i.label}</p>
            <p className="text-xs text-slate-500">{i.hint}</p>
          </div>
          <p className={`text-xl font-bold tabular-nums sm:mt-1 sm:text-2xl ${i.tone}`}>{formatSGD(i.value)}</p>
        </div>
      ))}
    </section>
  );
}
