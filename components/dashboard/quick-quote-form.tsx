"use client";

import { CircleCheck, LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PhoneInput } from "@/components/ui/phone-input";
import type { DashboardActions } from "@/lib/dashboard-types";
import { centsToInputString, DEFAULT_DEPOSIT_CENTS } from "@/lib/money";
import { slotPresets } from "@/lib/slot-presets";
import type { Quote } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";
import { quoteMessage, waLink } from "@/lib/whatsapp";

const DEPOSIT_KEY = "ql:last-deposit";

function readLastDeposit(): string | null {
  try {
    return window.localStorage.getItem(DEPOSIT_KEY);
  } catch {
    return null;
  }
}

function saveLastDeposit(v: string) {
  try {
    window.localStorage.setItem(DEPOSIT_KEY, v);
  } catch {
    // Private mode or storage disabled: remembering the deposit is a convenience only.
  }
}

export function QuickQuoteForm({
  actions,
  companyName,
  chips,
  linkBase,
  nowMs,
  onCreated,
  onLimitReached,
}: {
  actions: DashboardActions;
  companyName: string;
  chips: string[];
  /** Absolute URL prefix for customer links, e.g. https://slotlocksg.com/q/ */
  linkBase: string;
  nowMs: number;
  onCreated: (q: Quote) => void;
  onLimitReached: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [scope, setScope] = useState("");
  const [slot, setSlot] = useState("");
  const [total, setTotal] = useState("");
  const [deposit, setDeposit] = useState(centsToInputString(DEFAULT_DEPOSIT_CENTS));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<{ url: string; name: string } | null>(null);

  const presets = useMemo(() => slotPresets(new Date(nowMs)), [nowMs]);

  // Restore the last used deposit after hydration (localStorage is browser-only).
  useEffect(() => {
    const last = readLastDeposit();
    if (last !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from browser storage
      setDeposit(last);
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const res = await actions.createQuote({
        customer_name: name,
        customer_phone: phone,
        service_scope: scope,
        proposed_slot: slot,
        total,
        deposit: deposit === "" ? "0" : deposit,
      });
      if (!res.ok) {
        if (res.limitReached) onLimitReached();
        setErrors(res.errors ?? {});
        setMessage(res.message ?? (res.errors ? "Please fix the highlighted fields." : null));
        return;
      }
      const q = res.quote;
      const url = waLink(
        q.customer_phone,
        quoteMessage({
          customerName: q.customer_name,
          companyName,
          serviceScope: q.service_scope,
          proposedSlot: q.proposed_slot,
          totalCents: q.total_cents,
          depositCents: q.deposit_cents,
          link: `${linkBase}${q.id}`,
        }),
      );
      saveLastDeposit(deposit === "" ? "0" : deposit);
      onCreated(q);
      setSent({ url, name: q.customer_name });
      setName("");
      setPhone("");
      setScope("");
      setSlot("");
      setTotal("");
      const w = window.open(url, "_blank");
      if (w) w.opener = null;
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const chipClass = (active: boolean) =>
    `chip ${active ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`;

  return (
    <section className="card" aria-labelledby="quick-quote-title">
      <h2 id="quick-quote-title" className="text-lg font-bold">
        10-Second Quick Quote
      </h2>

      {sent && (
        <div className="mt-3 rounded-xl border border-pay-500/30 bg-green-50 p-3" role="status">
          <div className="flex items-start gap-2">
            <CircleCheck className="mt-0.5 shrink-0 text-pay-600" size={20} aria-hidden />
            <p className="flex-1 text-sm text-green-900">
              Quote for <strong>{sent.name}</strong> saved. If WhatsApp did not open, tap below.
            </p>
            <button type="button" className="btn btn-ghost -m-2 px-2" onClick={() => setSent(null)} aria-label="Dismiss">
              <X size={18} aria-hidden />
            </button>
          </div>
          <a href={sent.url} target="_blank" rel="noopener noreferrer" className="btn btn-wa mt-2 w-full">
            <MessageCircle size={18} aria-hidden /> Open WhatsApp
          </a>
        </div>
      )}

      <form onSubmit={submit} className="mt-3 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="qq-name" className="label">
              Customer name
            </label>
            <input
              id="qq-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mrs Tan"
              autoComplete="off"
              aria-invalid={Boolean(errors.customer_name)}
            />
            {errors.customer_name && <p className="field-error">{errors.customer_name}</p>}
          </div>
          <div>
            <label htmlFor="qq-phone" className="label">
              Customer mobile (SG)
            </label>
            <PhoneInput id="qq-phone" name="customer_phone" value={phone} onChange={setPhone} error={errors.customer_phone} />
          </div>
        </div>

        <fieldset>
          <legend className="label">Service scope</legend>
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <button key={c} type="button" className={chipClass(scope === c)} aria-pressed={scope === c} onClick={() => setScope(c)}>
                {c}
              </button>
            ))}
          </div>
          <input
            aria-label="Service scope (custom)"
            className="input mt-2"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            placeholder="Or type, e.g. 3 units chemical wash + gas top-up"
            aria-invalid={Boolean(errors.service_scope)}
          />
          {errors.service_scope && <p className="field-error">{errors.service_scope}</p>}
        </fieldset>

        <fieldset>
          <legend className="label">Proposed slot</legend>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p.label} type="button" className={chipClass(slot === p.value)} aria-pressed={slot === p.value} onClick={() => setSlot(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          <input
            aria-label="Proposed slot (free text)"
            className="input mt-2"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            placeholder="e.g. Sat 20 Dec, 10:00 AM - 12:00 PM"
            aria-invalid={Boolean(errors.proposed_slot)}
          />
          {errors.proposed_slot && <p className="field-error">{errors.proposed_slot}</p>}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="qq-total" className="label">
              Total price (S$)
            </label>
            <input
              id="qq-total"
              className="input tabular-nums"
              inputMode="decimal"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="180"
              aria-invalid={Boolean(errors.total)}
            />
            {errors.total && <p className="field-error">{errors.total}</p>}
          </div>
          <div>
            <label htmlFor="qq-deposit" className="label">
              Deposit (S$)
            </label>
            <input
              id="qq-deposit"
              className="input tabular-nums"
              inputMode="decimal"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              placeholder="30"
              aria-invalid={Boolean(errors.deposit)}
            />
            <div className="mt-1 flex gap-1">
              {["30", "50", "0"].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`chip min-h-11 flex-1 justify-center px-2 ${deposit === d ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}
                  onClick={() => setDeposit(d)}
                >
                  {d === "0" ? "None" : `$${d}`}
                </button>
              ))}
            </div>
            {errors.deposit && <p className="field-error">{errors.deposit}</p>}
          </div>
        </div>

        {message && (
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
            {message}
          </p>
        )}

        <button type="submit" className="btn btn-wa w-full text-base" disabled={pending} aria-busy={pending}>
          {pending ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : <Send size={20} aria-hidden />}
          {pending ? "Saving quote…" : "Send Quote via WhatsApp"}
        </button>
      </form>
    </section>
  );
}
