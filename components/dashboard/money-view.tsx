"use client";

import { Info, MessageCircle, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { balanceCents, formatSGD } from "@/lib/money";
import { moneySummary, OVERDUE_DAYS } from "@/lib/pipeline";
import { formatSgDate, relativeAge } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, waLink } from "@/lib/whatsapp";

const monthFmt = new Intl.DateTimeFormat("en-SG", { timeZone: "Asia/Singapore", month: "long" });

function Tile({ label, value, hint, tone }: { label: string; value: number; hint: string; tone: "ok" | "wait" | "overdue" | "ink" }) {
  const color = { ok: "text-ok", wait: "text-wait", overdue: "text-overdue", ink: "text-ink" }[tone];
  return (
    <div className="card">
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <p className={`mt-1 font-display text-3xl font-extrabold tracking-tight tabular-nums ${value > 0 ? color : "text-ink"}`}>{formatSGD(value)}</p>
      <p className="mt-1 text-xs text-ink-soft">{hint}</p>
    </div>
  );
}

export function MoneyView({
  quotes,
  nowMs,
  companyName,
  linkBase,
  quotesHref,
}: {
  quotes: Quote[];
  nowMs: number;
  companyName: string;
  linkBase: string;
  /** Where "See quotes" goes; omitted in the demo. */
  quotesHref?: string;
}) {
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const m = useMemo(() => moneySummary(quotes, now), [quotes, now]);
  const month = monthFmt.format(now);
  const owed = [...m.overdue.map((q) => ({ q, overdue: true })), ...m.due.map((q) => ({ q, overdue: false }))];

  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Totals">
        <Tile
          label="Deposits received"
          value={m.depositsThisMonthCents}
          tone="ok"
          hint={`${m.depositsThisMonth.length} in ${month}${m.balancesPaidThisMonthCents > 0 ? `, plus ${formatSGD(m.balancesPaidThisMonthCents)} in balances` : ""}`}
        />
        <Tile label="Balances due" value={m.dueCents} tone="wait" hint={`Jobs done in the last ${OVERDUE_DAYS} days`} />
        <Tile label="Overdue" value={m.overdueCents} tone="overdue" hint={`Unpaid ${OVERDUE_DAYS}+ days after the job`} />
      </section>

      {m.toConfirmCents > 0 && (
        <p className="flex items-start gap-2 rounded-md bg-wait-soft p-3 text-sm text-ink">
          <Wallet size={18} className="mt-0.5 shrink-0 text-wait" aria-hidden />
          <span>
            Customers say they paid {formatSGD(m.toConfirmCents)} in deposits you have not confirmed yet.{" "}
            {quotesHref && (
              <Link href={`${quotesHref}?tab=action`} className="font-semibold underline">
                Check them
              </Link>
            )}
          </span>
        </p>
      )}

      <section aria-labelledby="owed-title">
        <h2 id="owed-title" className="mb-2 font-display text-lg font-extrabold text-ink">
          Who owes you
        </h2>
        {owed.length === 0 ? (
          <p className="rounded-card border border-dashed border-line px-4 py-5 text-sm text-ink-soft">
            Nobody owes you a balance right now. When you mark a job done with money still to collect, it shows here.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {owed.map(({ q, overdue }) => {
              const url = waLink(
                q.customer_phone,
                balanceChaseMessage({ customerName: q.customer_name, companyName, totalCents: q.total_cents, depositCents: q.deposit_cents, link: `${linkBase}${q.id}` }),
              );
              return (
                <li key={q.id} className="flex items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{q.customer_name}</p>
                    <p className={`text-sm ${overdue ? "font-semibold text-overdue" : "text-ink-soft"}`}>
                      {q.job_done_at ? `Job done ${relativeAge(q.job_done_at, now)}` : "Job done"}
                      {overdue && " · overdue"}
                    </p>
                  </div>
                  <p className="font-display font-extrabold text-ink tabular-nums">{formatSGD(balanceCents(q.total_cents, q.deposit_cents))}</p>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-wa shrink-0 px-3" aria-label={`Chase ${q.customer_name} on WhatsApp`}>
                    <MessageCircle size={18} aria-hidden /> <span className="hidden sm:inline">Chase</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="received-title">
        <h2 id="received-title" className="mb-2 font-display text-lg font-extrabold text-ink">
          Deposits received in {month}
        </h2>
        {m.depositsThisMonth.length === 0 ? (
          <p className="rounded-card border border-dashed border-line px-4 py-5 text-sm text-ink-soft">
            No deposits yet this month. They show here when you confirm a payment.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {m.depositsThisMonth.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{q.customer_name}</p>
                  <p className="truncate text-sm text-ink-soft">
                    {q.deposit_confirmed_at && formatSgDate(q.deposit_confirmed_at)} · {q.service_scope}
                  </p>
                </div>
                <p className="font-display font-extrabold text-ok tabular-nums">{formatSGD(q.deposit_cents)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="flex items-start gap-2 text-sm text-ink-soft">
        <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
        These are the payments you have marked as received. Customers pay by PayNow straight into your bank; SlotLock never holds
        the money.
      </p>
    </div>
  );
}
