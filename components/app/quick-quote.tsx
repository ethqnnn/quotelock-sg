"use client";

import { Minus, Plus, Send } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { formatMoney } from "@/lib/money";
import { clampUnits, MAX_UNITS } from "@/lib/presets";
import type { QuoteDraft } from "./quote-draft";

/**
 * Desktop Home's Quick quote: the whole quote in one mist panel. The slot comes from clicking an open
 * cell on the board next to it.
 */
export function QuickQuote({ draft, upgradeHref }: { draft: QuoteDraft; upgradeHref: string }) {
  const e = draft.errors;

  if (draft.limitReached) {
    return (
      <Panel>
        <p className="text-base">You have used your 10 free jobs. Upgrade to keep sending quotes.</p>
        <a href={upgradeHref} className={buttonClass("white", "w-full")}>
          Upgrade from S$39 a month
        </a>
      </Panel>
    );
  }

  if (draft.sent) {
    return (
      <Panel>
        <div className="flex flex-col gap-2" role="status">
          <p className="text-body font-bold">Quote ready for {draft.sent.name}</p>
          <p className="text-secondary text-sub">WhatsApp should have opened with the message. Tap send there.</p>
        </div>
        <a href={draft.sent.url} target="_blank" rel="noopener noreferrer" className={buttonClass("white", "w-full")}>
          <Send size={18} aria-hidden /> Open WhatsApp again
        </a>
        <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => draft.setSent(null)}>
          Write another quote
        </button>
      </Panel>
    );
  }

  const stepper = "flex h-[34px] w-[38px] items-center justify-center rounded-cell bg-mist text-ink disabled:opacity-40";

  return (
    <Panel>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="qq-name" className="mb-1.5 block text-small font-medium text-sub">
            Customer name
          </label>
          <input
            id="qq-name"
            className="input h-12 min-h-12 rounded-[10px] bg-surface px-3 text-base"
            value={draft.name}
            onChange={(ev) => draft.setName(ev.target.value)}
            placeholder="Mrs Tan"
            autoComplete="off"
            aria-invalid={Boolean(e.customer_name)}
          />
          {e.customer_name && <p className="field-error">{e.customer_name}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="qq-phone" className="mb-1.5 block text-small font-medium text-sub">
            WhatsApp number
          </label>
          <PhoneInput id="qq-phone" name="customer_phone" tone="white" value={draft.phone} onChange={draft.setPhone} error={e.customer_phone || undefined} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-small font-medium text-sub" id="qq-service">
          Service
        </span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="qq-service">
          {draft.services.map((s, i) => {
            const on = draft.serviceIndex === i;
            return (
              <button
                key={`${s.name}-${i}`}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => draft.pickService(i)}
                className={`min-h-10 rounded-[10px] px-3.5 text-secondary font-bold transition-colors ${on ? "bg-pine text-white" : "bg-surface text-ink ring-1 ring-line ring-inset hover:ring-sub"}`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
        {(e.service_scope || e.total) && <p className="field-error mt-0">{e.service_scope || e.total}</p>}
        {draft.service && (
          <div className="mt-1 flex items-center justify-between gap-3">
            {draft.ownPriced ? (
              <label className="flex items-center gap-2 text-secondary text-sub">
                Your price S$
                <input
                  className="h-10 w-28 rounded-cell bg-surface px-2.5 text-base text-ink focus:outline-none"
                  inputMode="decimal"
                  value={draft.ownPrice}
                  onChange={(ev) => draft.setOwnPrice(ev.target.value)}
                  placeholder="450"
                  aria-label="Your price (S$)"
                />
              </label>
            ) : (
              <>
                <span className="text-secondary text-sub">{formatMoney(draft.service.priceCents)} / unit</span>
                <div className="flex items-center gap-1 rounded-[10px] bg-surface p-[3px]" role="group" aria-label="Units">
                  <button type="button" className={stepper} aria-label="One fewer unit" disabled={draft.units <= 1} onClick={() => draft.setUnits(clampUnits(draft.units - 1))}>
                    <Minus size={16} aria-hidden />
                  </button>
                  <span className="min-w-16 text-center text-secondary font-bold" aria-live="polite">
                    {draft.units} {draft.units === 1 ? "unit" : "units"}
                  </span>
                  <button type="button" className={stepper} aria-label="One more unit" disabled={draft.units >= MAX_UNITS} onClick={() => draft.setUnits(clampUnits(draft.units + 1))}>
                    <Plus size={16} aria-hidden />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <dl className="flex flex-col gap-2.5 border-y border-line py-3.5 text-base">
        <div className="flex justify-between gap-3">
          <dt className="text-sub">Slot</dt>
          <dd className={`text-right ${draft.slot ? "font-bold" : "text-sub"}`}>{draft.slotText || "Click an open slot on the board"}</dd>
        </div>
        {e.proposed_slot && <p className="field-error mt-0">{e.proposed_slot}</p>}
        <div className="flex justify-between gap-3">
          <dt className="text-sub">Total</dt>
          <dd className="font-bold">{draft.totalCents ? formatMoney(draft.totalCents) : "S$0"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-sub">{draft.percent > 0 ? `Deposit (${draft.percent}%)` : "Deposit"}</dt>
          <dd className="font-bold">{draft.depositCents > 0 ? formatMoney(draft.depositCents) : "None"}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-1.5">
        <span className="text-small text-sub">Preview</span>
        {(draft.totalCents ?? 0) > 0 ? (
          <p className="rounded-[12px_12px_4px_12px] bg-bubble px-3 py-2.5 text-small leading-normal whitespace-pre-line text-ink">
            {draft.preview("").trimEnd()}
            {"\n"}
            <span className="text-[#0B63C4] underline">slotlocksg.com/q/…</span>
          </p>
        ) : (
          <p className="text-small text-sub">Pick a service to see the WhatsApp message.</p>
        )}
      </div>

      {draft.message && (
        <p className="text-secondary font-medium text-red" role="alert">
          {draft.message}
        </p>
      )}

      <Button
        variant="primary"
        icon={Send}
        busy={draft.pending}
        className="min-h-13 w-full"
        onClick={() => {
          if (draft.check("all")) void draft.send();
        }}
      >
        {draft.pending ? "Saving quote…" : "Send on WhatsApp"}
      </Button>
    </Panel>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="qq-title" className="flex flex-col gap-[18px] rounded-panel bg-mist p-[22px]">
      <h2 id="qq-title" className="text-[20px] font-bold tracking-[-0.01em]">
        Quick quote
      </h2>
      {children}
    </section>
  );
}
