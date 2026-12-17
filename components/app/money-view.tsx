"use client";

import { MessageCircle } from "lucide-react";
import { useMemo } from "react";
import { buttonClass } from "@/components/ui/button";
import { balanceCents, formatMoney } from "@/lib/money";
import { moneySummary } from "@/lib/pipeline";
import { daysBetween } from "@/lib/slots";
import { statusLine, TONE_CLASS } from "@/lib/status-line";
import { SG_TZ, sgDateString } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { balanceChaseMessage, waLink } from "@/lib/whatsapp";
import { AppPage, PageHeader } from "./app-shell";
import { RouteLink } from "./routes";

const monthFmt = new Intl.DateTimeFormat("en-SG", { timeZone: SG_TZ, month: "long" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG_TZ, weekday: "short", day: "numeric", month: "short" });

function when(iso: string, now: Date): string {
  const d = daysBetween(sgDateString(new Date(iso)), sgDateString(now));
  return d === 0 ? "Today" : d === 1 ? "Yesterday" : dayFmt.format(new Date(iso));
}

/** Money (DESIGN-SPEC section 5): two figures, Who owes you with Remind, and what came in this month. */
export function MoneyView({ quotes, nowMs, companyName, linkBase }: { quotes: Quote[]; nowMs: number; companyName: string; linkBase: string }) {
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const m = useMemo(() => moneySummary(quotes, now), [quotes, now]);
  const month = monthFmt.format(now);

  return (
    <AppPage>
      <PageHeader title="Money" />
      <div className="flex flex-col gap-7">
        <section className="grid grid-cols-2" aria-label="Totals">
          <div className="flex min-w-0 flex-col gap-0.5 border-r border-line pr-4">
            <span className="text-secondary text-sub">Owed to you</span>
            <span className="text-[32px] leading-tight font-bold tracking-[-0.03em] lg:text-figure">{formatMoney(m.owedCents)}</span>
            <span className="text-small text-sub">{m.owed.length === 1 ? "1 customer" : `${m.owed.length} customers`}</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 pl-4">
            <span className="text-secondary text-sub">In this month</span>
            <span className="text-[32px] leading-tight font-bold tracking-[-0.03em] lg:text-figure">{formatMoney(m.cameInCents)}</span>
            <span className="text-small text-sub">{month}</span>
          </div>
        </section>

        {m.toConfirmCents > 0 && (
          <p className="text-secondary text-pine">
            <strong>Customers say they paid {formatMoney(m.toConfirmCents)} in deposits.</strong> Check your bank app, then lock the slots on{" "}
            <RouteLink to="home" className="font-bold underline underline-offset-2">
              Home
            </RouteLink>
            .
          </p>
        )}

        <section aria-labelledby="owes-title" className="flex flex-col">
          <h2 id="owes-title" className="mb-1 text-section font-bold">
            Who owes you
          </h2>
          {m.owed.length === 0 ? (
            <p className="border-b border-line py-4 text-base text-sub">Nobody owes you a balance. When you mark a job done with money still to collect, it shows here.</p>
          ) : (
            <ul className="flex flex-col">
              {m.owed.map((q) => {
                const line = statusLine(q, now);
                const url = waLink(
                  q.customer_phone,
                  balanceChaseMessage({ customerName: q.customer_name, companyName, totalCents: q.total_cents, depositCents: q.deposit_cents, link: `${linkBase}${q.id}` }),
                );
                return (
                  <li key={q.id} className="flex items-center gap-3 border-b border-line py-3.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="flex justify-between gap-2 text-body font-bold">
                        <span className="truncate">{q.customer_name}</span>
                        <span className="shrink-0">{formatMoney(balanceCents(q.total_cents, q.deposit_cents))}</span>
                      </p>
                      <p className="truncate text-secondary text-sub">{q.service_scope}</p>
                      <p className={`text-secondary font-bold ${TONE_CLASS[line.tone]}`}>{line.text}</p>
                    </div>
                    <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "min-h-11 shrink-0 px-3.5 text-secondary")} aria-label={`Remind ${q.customer_name} on WhatsApp`}>
                      <MessageCircle size={18} aria-hidden /> Remind
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="came-title" className="flex flex-col">
          <h2 id="came-title" className="mb-1 text-section font-bold">
            Came in
          </h2>
          {m.cameIn.length === 0 ? (
            <p className="border-b border-line py-4 text-base text-sub">Nothing marked as received in {month} yet.</p>
          ) : (
            <ul className="flex flex-col">
              {m.cameIn.map((c) => (
                <li key={`${c.quote.id}-${c.kind}`} className="flex min-h-15 items-center justify-between gap-3 border-b border-line py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-base font-medium">
                      {c.quote.customer_name}, {c.kind === "deposit" ? "deposit" : c.kind === "balance" ? "balance" : "paid in full"}
                    </span>
                    <span className="block text-small text-sub">{when(c.at, now)}</span>
                  </span>
                  <span className="shrink-0 text-body font-bold text-pine">+{formatMoney(c.cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-small text-sub">
          These are the payments you marked as received. Customers pay by PayNow straight into your bank. SlotLock never holds the money.
        </p>
      </div>
    </AppPage>
  );
}
