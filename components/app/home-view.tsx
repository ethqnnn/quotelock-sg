"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Toast, type ToastData } from "@/components/ui/toast";
import { formatMoney } from "@/lib/money";
import { bookedThisWeek, groupQuotes, moneySummary, needsYou } from "@/lib/pipeline";
import { boardBookings, boardDays, dayLabel, slotKey, WINDOW_INFO } from "@/lib/slots";
import { SG_TZ } from "@/lib/time";
import type { Quote } from "@/lib/types";
import { BusinessSheet } from "./business-sheet";
import { QuickQuote } from "./quick-quote";
import { useQuoteDraft, type QuoteDraftOptions } from "./quote-draft";
import { QuoteItem, type QuoteContext } from "./quote-item";
import { RouteLink, useNavigate } from "./routes";
import { Legend, SlotBoard, type BoardCell } from "./slot-board";

const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG_TZ, hour: "numeric", hourCycle: "h23" });
const dateLineFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG_TZ, weekday: "long", day: "numeric", month: "long" });
const monthFmt = new Intl.DateTimeFormat("en-SG", { timeZone: SG_TZ, month: "long" });

export function greeting(now: Date): string {
  const h = Number(hourFmt.format(now));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Home (DESIGN-SPEC section 5). Phones: greeting, "Owed to you", Needs you, This week board. Desktop:
 * date and greeting with New quote, three figures, board and Needs you on the left, Quick quote on
 * the right. Used by /app and the /try demo.
 */
export function HomeView({
  quotes,
  ctx,
  onUpdated,
  draftOptions,
  upgradeHref,
  intro,
}: {
  quotes: Quote[];
  ctx: QuoteContext;
  onUpdated: (q: Quote) => void;
  /** For the desktop Quick quote. */
  draftOptions: QuoteDraftOptions;
  upgradeHref: string;
  /** Demo: a short "try this" panel under the greeting. */
  intro?: React.ReactNode;
}) {
  const now = useMemo(() => new Date(ctx.nowMs), [ctx.nowMs]);
  const navigate = useNavigate();
  const draft = useQuoteDraft(draftOptions);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const money = useMemo(() => moneySummary(quotes, now), [quotes, now]);
  const needs = useMemo(() => needsYou(quotes, now, ctx.offsetMs ?? 0), [quotes, now, ctx.offsetMs]);
  const groups = useMemo(() => groupQuotes(quotes, now, ctx.offsetMs ?? 0), [quotes, now, ctx.offsetMs]);
  const booked = useMemo(() => bookedThisWeek(quotes, now), [quotes, now]);
  const days = useMemo(() => boardDays(now), [now]);
  const cells = useMemo(() => {
    const m = new Map<string, BoardCell>();
    for (const [k, b] of boardBookings(quotes, days)) m.set(k, { state: b.state, name: b.quote.customer_name });
    return m;
  }, [quotes, days]);

  const firstRun = quotes.length === 0;
  const prominentId = needs.find((q) => q.status === "deposit_claimed")?.id;
  const owedSub = `${money.owed.length > 0 ? `${plural(money.owed.length, "customer")}, ` : ""}${formatMoney(money.cameInCents)} came in this month`;
  const next = booked[0];

  function updated(q: Quote, t?: ToastData) {
    onUpdated(q);
    if (t) setToast(t);
  }

  const waiting = groups.waiting.length;
  const lockedCount = groups.locked.length;

  return (
    <>
      <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-7 px-5 pt-2 pb-8 lg:gap-[30px] lg:px-10 lg:pt-8 lg:pb-12">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="hidden text-secondary text-sub lg:block">{dateLineFmt.format(now)}</p>
            <h1 className="text-title font-bold lg:mt-1 lg:text-[34px] lg:tracking-[-0.025em]">{greeting(now)}</h1>
          </div>
          <RouteLink to="new" className={buttonClass("primary", "hidden min-h-12 rounded-btn px-5 text-base lg:inline-flex")}>
            <Plus size={20} aria-hidden /> New quote
          </RouteLink>
        </header>

        {intro}

        {!firstRun && (
          <>
            <section className="flex items-end justify-between gap-4 lg:hidden" aria-labelledby="owed-label">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span id="owed-label" className="text-secondary text-sub">
                  Owed to you
                </span>
                <span className="text-money font-bold">{formatMoney(money.owedCents)}</span>
                <span className="text-secondary text-sub">{owedSub}</span>
              </div>
              <RouteLink to="money" className={buttonClass("tonal", "min-h-11 shrink-0 px-4")}>
                See who
              </RouteLink>
            </section>

            <section className="hidden grid-cols-3 border-y border-line lg:grid" aria-label="Summary">
              <Figure label="Owed to you" value={formatMoney(money.owedCents)} sub={money.owed.length ? plural(money.owed.length, "customer") : "Nobody owes you"} />
              <Figure label="Came in this month" value={formatMoney(money.cameInCents)} sub={monthFmt.format(now)} />
              <Figure
                label="Booked this week"
                value={plural(booked.length, "job")}
                sub={next ? `Next: ${dayLabel(next.slot_date!)}, ${WINDOW_INFO[next.slot_window!].range}` : "Nothing booked yet"}
                last
              />
            </section>
          </>
        )}

        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-col gap-8 lg:flex-[3_1_520px]">
            {firstRun ? (
              <section className="flex flex-col gap-3" aria-labelledby="first-title">
                <h2 id="first-title" className="text-section font-bold lg:text-[20px]">
                  Create your first quote
                </h2>
                <p className="text-sub">Pick a customer, a job and a time. WhatsApp opens with the message ready. It takes about a minute.</p>
                <RouteLink to="new" className={buttonClass("primary", "w-full lg:hidden")}>
                  Create your first quote
                </RouteLink>
                <p className="hidden text-sub lg:block">Use Quick quote on the right, or click an open slot on the board.</p>
              </section>
            ) : (
              <section className="flex flex-col lg:order-2" aria-labelledby="needs-title">
                <h2 id="needs-title" className="mb-1 text-section font-bold lg:text-[20px]">
                  Needs you <span className="text-base font-medium text-sub">{needs.length}</span>
                </h2>
                {needs.length === 0 ? (
                  <p className="border-b border-line py-4 text-base text-sub">Nothing needs you right now.</p>
                ) : (
                  <ul className="flex flex-col">
                    {needs.map((q) => (
                      <QuoteItem key={q.id} quote={q} ctx={ctx} onUpdated={updated} prominent={q.id === prominentId} />
                    ))}
                  </ul>
                )}
                <RouteLink to="quotes" className="flex min-h-14 items-center gap-3 border-b border-line text-body font-bold hover:bg-mist/60">
                  <span className="min-w-0 flex-1">
                    {waiting > 0 ? `${plural(waiting, "quote")} waiting for a reply` : "All quotes"}
                    {lockedCount > 0 && <span className="block text-secondary font-normal text-sub">{plural(lockedCount, "job")} booked</span>}
                  </span>
                  <ChevronRight size={20} className="text-sub" aria-hidden />
                </RouteLink>
              </section>
            )}

            <section className="flex flex-col gap-3.5 lg:order-1" aria-labelledby="week-title">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="week-title" className="text-section font-bold lg:text-[20px]">
                  This week
                </h2>
                <span className="hidden text-small text-sub lg:inline">Click an open slot to quote for it.</span>
              </div>
              <div className="lg:hidden">
                <SlotBoard layout="rows" days={days} cells={cells} onPick={(slot) => navigate("new", { slot })} label="This week" />
              </div>
              <div className="hidden lg:block">
                <SlotBoard
                  layout="columns"
                  days={days}
                  cells={cells}
                  picked={draft.slot ? slotKey(draft.slot) : null}
                  onPick={(slot) => {
                    draft.setSlot(slot);
                    if (draft.sent) draft.setSent(null);
                  }}
                  canPickHeld
                  pickMode
                  label="This week. Click an open slot to use it in Quick quote."
                />
              </div>
              <Legend />
              <p className="text-small text-sub lg:hidden">Tap an open slot to quote for it.</p>
            </section>
          </div>

          <aside className="hidden lg:block lg:flex-[2_1_340px]">
            <QuickQuote draft={draft} upgradeHref={upgradeHref} />
          </aside>
        </div>
      </main>

      <Toast toast={toast} onClose={closeToast} />
      {draft.businessSheet && (
        <BusinessSheet
          save={draftOptions.actions.saveBusiness}
          initialName={draft.bizName}
          onClose={() => draft.setBusinessSheet(false)}
          onSaved={draft.businessSaved}
        />
      )}
    </>
  );
}

function Figure({ label, value, sub, last = false }: { label: string; value: string; sub: string; last?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 py-[18px] pr-6 ${last ? "" : "mr-6 border-r border-line"}`}>
      <span className="text-secondary text-sub">{label}</span>
      <span className="text-figure font-bold">{value}</span>
      <span className="text-small text-sub">{sub}</span>
    </div>
  );
}
