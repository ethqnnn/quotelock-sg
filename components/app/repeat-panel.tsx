"use client";

import { MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { useI18n } from "@/components/i18n/provider";
import { buttonClass } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { ToastData } from "@/components/ui/toast";
import { serverText } from "@/lib/i18n";
import { monthName, monthShort } from "@/lib/i18n/dates";
import { dueForService } from "@/lib/repeat";
import type { Quote } from "@/lib/types";
import { serviceReminderMessage, waLink } from "@/lib/whatsapp";
import type { QuoteContext } from "./quote-item";

/**
 * Home's Repeat business panel (DESIGN-SPEC section 5): "N customers are due for a service". Tapping
 * it lists them; each "Remind" opens WhatsApp with a reminder in the customer's language (SlotLock
 * sends nothing itself) and hides that customer for 30 days.
 */
export function RepeatPanel({ quotes, ctx, onUpdated }: { quotes: Quote[]; ctx: QuoteContext; onUpdated: (q: Quote, toast?: ToastData) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Reminded in this visit: hidden at once, before the server answers. */
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const { lang, t } = useI18n();
  const h = t.home;
  const now = useMemo(() => new Date(ctx.nowMs + (ctx.offsetMs ?? 0)), [ctx.nowMs, ctx.offsetMs]);
  const due = useMemo(
    () => dueForService(quotes, now, ctx.groupByName).filter((d) => !sent.has(d.last.id)),
    [quotes, now, ctx.groupByName, sent],
  );

  if (due.length === 0 && !open) return null;

  async function remind(q: Quote) {
    setError(null);
    setSent((s) => new Set(s).add(q.id));
    try {
      const res = await ctx.actions.markReminded(q.id);
      if (!res.ok) {
        setError(serverText(t, res.error));
        return;
      }
      onUpdated(res.quote, { message: h.dueReminded(q.customer_name) });
    } catch {
      setError(t.common.offline);
    }
  }

  return (
    <section className="panel flex flex-col gap-3 lg:order-3" aria-labelledby="repeat-title">
      <div className="flex flex-col gap-0.5">
        <h2 id="repeat-title" className="text-body font-bold">
          {h.dueTitle(due.length)}
        </h2>
        <p className="text-secondary text-sub">{h.dueSub}</p>
      </div>
      <button type="button" className={buttonClass("tonal", "w-full bg-surface sm:w-auto sm:self-start")} onClick={() => setOpen(true)}>
        {h.seeWho}
      </button>

      {open && (
        <Sheet title={h.dueSheet} onClose={() => setOpen(false)}>
          <p className="-mt-2 text-secondary text-sub">{h.dueSheetSub}</p>
          {due.length === 0 ? (
            <p className="border-t border-line py-4 text-base text-sub">{h.dueAllDone}</p>
          ) : (
            <ul className="flex flex-col border-t border-line">
              {due.map(({ last: q, doneAt }) => {
                const cl = q.customer_language ?? "en";
                const href = waLink(
                  q.customer_phone,
                  serviceReminderMessage({ customerName: q.customer_name, companyName: ctx.companyName, job: q.service_scope, month: monthName(new Date(doneAt), cl) }, cl),
                );
                return (
                  <li key={q.id} className="flex items-center gap-3 border-b border-line py-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-body font-bold">{q.customer_name}</span>
                      <span className="text-secondary text-sub">{h.dueLast(q.service_scope, monthShort(new Date(doneAt), lang))}</span>
                    </div>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void remind(q)}
                      aria-label={h.remindAria(q.customer_name)}
                      className={buttonClass("tonal", "min-h-11 shrink-0 px-4")}
                    >
                      <MessageCircle size={18} aria-hidden /> {t.common.remind}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {error && (
            <p className="text-secondary font-medium text-red" role="alert">
              {error}
            </p>
          )}
          <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setOpen(false)}>
            {t.common.done}
          </button>
        </Sheet>
      )}
    </section>
  );
}
