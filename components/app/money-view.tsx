"use client";

import { MessageCircle } from "lucide-react";
import { useMemo } from "react";
import { useI18n } from "@/components/i18n/provider";
import { buttonClass } from "@/components/ui/button";
import { balanceCents, formatMoney } from "@/lib/money";
import { moneySummary } from "@/lib/pipeline";
import type { Dict, Lang } from "@/lib/i18n";
import { monthName, shortDate } from "@/lib/i18n/dates";
import { daysBetween } from "@/lib/slots";
import { statusLine, TONE_CLASS } from "@/lib/status-line";
import { sgDateString } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, waLink } from "@/lib/whatsapp";
import { AppPage, PageHeader } from "./app-shell";
import { RouteLink } from "./routes";

function when(iso: string, now: Date, t: Dict["money"], lang: Lang): string {
  const d = daysBetween(sgDateString(new Date(iso)), sgDateString(now));
  return d === 0 ? t.today : d === 1 ? t.yesterday : shortDate(iso, lang);
}

/** Money (DESIGN-SPEC section 5): two figures, Who owes you with Remind, and what came in this month. */
export function MoneyView({ quotes, nowMs, companyName, linkBase }: { quotes: Quote[]; nowMs: number; companyName: string; linkBase: string }) {
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const m = useMemo(() => moneySummary(quotes, now), [quotes, now]);
  const { lang, t } = useI18n();
  const mt = t.money;
  const month = monthName(now, lang);

  return (
    <AppPage>
      <PageHeader title={mt.title} />
      <div className="flex flex-col gap-7">
        <section className="grid grid-cols-2" aria-label={mt.totals}>
          <div className="flex min-w-0 flex-col gap-0.5 border-r border-line pr-4">
            <span className="text-secondary text-sub">{t.home.owed}</span>
            <span className="text-[32px] leading-tight font-bold tracking-[-0.03em] tabular-nums lg:text-figure">{formatMoney(m.owedCents)}</span>
            <span className="text-small text-sub">{t.home.customers(m.owed.length)}</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 pl-4">
            <span className="text-secondary text-sub">{mt.inMonth}</span>
            <span className="text-[32px] leading-tight font-bold tracking-[-0.03em] tabular-nums lg:text-figure">{formatMoney(m.cameInCents)}</span>
            <span className="text-small text-sub">{month}</span>
          </div>
        </section>

        {m.toConfirmCents > 0 && (
          <p className="text-secondary text-pine">
            <strong>{mt.toConfirm(formatMoney(m.toConfirmCents))}</strong> {mt.toConfirmRest}{" "}
            <RouteLink to="home" className="font-bold underline underline-offset-2">
              {t.nav.home}
            </RouteLink>
            {lang === "zh" ? "。" : "."}
          </p>
        )}

        <section aria-labelledby="owes-title" className="flex flex-col">
          <h2 id="owes-title" className="mb-1 text-section font-bold">
            {mt.whoOwes}
          </h2>
          {m.owed.length === 0 ? (
            <p className="border-b border-line py-4 text-base text-sub">{mt.nobodyOwes}</p>
          ) : (
            <ul className="flex flex-col">
              {m.owed.map((q) => {
                const line = statusLine(q, now, 0, lang);
                const url = waLink(
                  q.customer_phone,
                  balanceChaseMessage(
                    { customerName: q.customer_name, companyName, totalCents: q.total_cents, depositCents: q.deposit_cents, link: `${linkBase}${q.id}`, warrantyDays: q.warranty_days },
                    q.customer_language ?? "en",
                  ),
                );
                return (
                  <li key={q.id} className="flex items-center gap-3 border-b border-line py-3.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="flex justify-between gap-2 text-body font-bold">
                        <span className="truncate">{q.customer_name}</span>
                        <span className="shrink-0 tabular-nums">{formatMoney(balanceCents(q.total_cents, q.deposit_cents))}</span>
                      </p>
                      <p className="truncate text-secondary text-sub">{q.service_scope}</p>
                      <p className={`text-secondary font-bold ${TONE_CLASS[line.tone]}`}>{line.text}</p>
                    </div>
                    <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "min-h-11 shrink-0 px-3.5 text-secondary")} aria-label={mt.remindAria(q.customer_name)}>
                      <MessageCircle size={18} aria-hidden /> {t.common.remind}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="came-title" className="flex flex-col">
          <h2 id="came-title" className="mb-1 text-section font-bold">
            {mt.cameIn}
          </h2>
          {m.cameIn.length === 0 ? (
            <p className="border-b border-line py-4 text-base text-sub">{mt.nothingIn(month)}</p>
          ) : (
            <ul className="flex flex-col">
              {m.cameIn.map((c) => (
                <li key={`${c.quote.id}-${c.kind}`} className="flex min-h-15 items-center justify-between gap-3 border-b border-line py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-base font-medium">
                      {c.quote.customer_name}
                      {lang === "zh" ? "，" : ", "}
                      {c.kind === "deposit" ? mt.kindDeposit : c.kind === "balance" ? mt.kindBalance : mt.kindFull}
                    </span>
                    <span className="block text-small text-sub">{when(c.at, now, mt, lang)}</span>
                  </span>
                  <span className="shrink-0 text-body font-bold text-pine tabular-nums">+{formatMoney(c.cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-small text-sub">{mt.footnote}</p>
      </div>
    </AppPage>
  );
}
