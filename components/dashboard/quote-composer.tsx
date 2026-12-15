"use client";

import { CircleCheck, Eye, ListChecks, LoaderCircle, MessageCircle, Minus, Plus, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { PhoneInput } from "@/components/ui/phone-input";
import { hasBusinessBasics } from "@/lib/business";
import type { DashboardActions } from "@/lib/dashboard-types";
import { centsToInputString, formatSGD, parseDollarsToCents } from "@/lib/money";
import { clampUnits, depositForPercent, MAX_UNITS, scopeWithUnits, totalForUnits, type ServicePreset } from "@/lib/presets";
import { slotPresets } from "@/lib/slot-presets";
import type { Quote } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";
import { greetingName, quoteMessage, waLink } from "@/lib/whatsapp";
import { BusinessSheet } from "./business-sheet";
import { QuotePreview } from "./quote-preview";

const DEPOSIT_CHOICES = [0, 20, 30, 50] as const;

interface Sent {
  url: string;
  name: string;
  totalCents: number;
  depositCents: number;
}

export function QuoteComposer({
  actions,
  companyName,
  presets,
  depositPercent,
  needsBusiness: initialNeedsBusiness,
  linkBase,
  nowMs,
  onCreated,
  limitReached: initialLimitReached = false,
  upgradeHref,
  quotesHref,
  onViewQuotes,
}: {
  actions: DashboardActions;
  companyName: string;
  presets: ServicePreset[];
  /** The contractor's default deposit, as a percent of the price. */
  depositPercent: number;
  /** Business name or PayNow ID not set yet: ask for them in a sheet at first send. */
  needsBusiness: boolean;
  /** Absolute URL prefix for customer links, e.g. https://slotlocksg.com/q/ */
  linkBase: string;
  nowMs: number;
  onCreated?: (q: Quote) => void;
  limitReached?: boolean;
  upgradeHref: string;
  /** Where "See your quotes" goes (real app), or a handler (demo tabs). */
  quotesHref?: string;
  onViewQuotes?: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [scope, setScope] = useState("");
  const [units, setUnits] = useState(1);
  const [unitPrice, setUnitPrice] = useState("");
  const [slot, setSlot] = useState("");
  const [percent, setPercent] = useState<number>(depositPercent);
  const [depositOverride, setDepositOverride] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [limitReached, setLimitReached] = useState(initialLimitReached);
  const [needsBusiness, setNeedsBusiness] = useState(initialNeedsBusiness);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bizName, setBizName] = useState(companyName);
  const priceRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const slots = useMemo(() => slotPresets(new Date(nowMs)), [nowMs]);
  const unitCents = parseDollarsToCents(unitPrice);
  const totalCents = totalForUnits(unitCents, units);
  // The deposit follows the chosen percent of the total until the contractor types their own amount.
  const deposit = depositOverride ?? (totalCents ? centsToInputString(depositForPercent(totalCents, percent)) : percent === 0 ? "0" : "");
  const depositCents = parseDollarsToCents(deposit === "" ? "0" : deposit) ?? 0;
  const fullScope = scopeWithUnits(scope, units);

  function pickService(p: ServicePreset) {
    setScope(p.name);
    if (p.price_cents > 0) setUnitPrice(centsToInputString(p.price_cents));
    else {
      setUnitPrice("");
      priceRef.current?.focus();
    }
  }

  function pickPercent(p: number) {
    setPercent(p);
    setDepositOverride(null);
  }

  function reset() {
    setName("");
    setPhone("");
    setScope("");
    setUnits(1);
    setUnitPrice("");
    setSlot("");
    setPercent(depositPercent);
    setDepositOverride(null);
    setErrors({});
    setMessage(null);
  }

  async function send(businessName: string) {
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const res = await actions.createQuote({
        customer_name: name,
        customer_phone: phone,
        service_scope: fullScope,
        proposed_slot: slot,
        // A missing or invalid price goes through as typed, so the server's own error shows on the field.
        total: totalCents ? centsToInputString(totalCents) : unitPrice,
        deposit: deposit === "" ? "0" : deposit,
      });
      if (!res.ok) {
        if (res.needsBusiness) {
          setNeedsBusiness(true);
          setSheetOpen(true);
          return;
        }
        if (res.limitReached) {
          setLimitReached(true);
          return;
        }
        setErrors(res.errors ?? {});
        setMessage(res.message ?? (res.errors ? "Please fix the highlighted fields." : null));
        return;
      }
      const q = res.quote;
      const url = waLink(
        q.customer_phone,
        quoteMessage({
          customerName: q.customer_name,
          companyName: businessName,
          serviceScope: q.service_scope,
          proposedSlot: q.proposed_slot,
          totalCents: q.total_cents,
          depositCents: q.deposit_cents,
          link: `${linkBase}${q.id}`,
        }),
      );
      onCreated?.(q);
      setSent({ url, name: q.customer_name, totalCents: q.total_cents, depositCents: q.deposit_cents });
      reset();
      window.scrollTo({ top: 0 });
      const w = window.open(url, "_blank");
      if (w) w.opener = null;
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (needsBusiness) {
      setSheetOpen(true);
      return;
    }
    void send(bizName);
  }

  if (limitReached) {
    return (
      <div className="card max-w-xl" role="alert">
        <p className="flex items-center gap-2 font-display text-lg font-extrabold text-ink">
          <Sparkles size={20} className="text-accent-strong" aria-hidden /> You have used your 10 free jobs
        </p>
        <p className="mt-1 text-ink-soft">Upgrade to keep sending quotes. Your existing jobs and customer pages keep working either way.</p>
        <Link href={upgradeHref} className="btn btn-primary mt-4 w-full">
          Upgrade from S$39 a month
        </Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="card animate-rise max-w-xl text-center" role="status">
        <CircleCheck size={44} className="mx-auto text-ok" aria-hidden />
        <h2 className="mt-2 font-display text-title font-extrabold text-ink">Quote ready for {sent.name}</h2>
        <p className="mt-1 text-ink-soft">
          WhatsApp should have opened with the message. Tap send there.
          {sent.depositCents > 0 && ` When ${sent.name} pays the ${formatSGD(sent.depositCents)} deposit, you will get an email.`}
        </p>
        <a href={sent.url} target="_blank" rel="noopener noreferrer" className="btn btn-wa mt-4 w-full">
          <MessageCircle size={18} aria-hidden /> Open WhatsApp again
        </a>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setSent(null);
              window.setTimeout(() => nameRef.current?.focus(), 0);
            }}
          >
            <Plus size={18} aria-hidden /> New quote
          </button>
          {quotesHref ? (
            <Link href={quotesHref} className="btn btn-outline">
              <ListChecks size={18} aria-hidden /> Your quotes
            </Link>
          ) : (
            <button type="button" className="btn btn-outline" onClick={onViewQuotes}>
              <ListChecks size={18} aria-hidden /> Your quotes
            </button>
          )}
        </div>
      </div>
    );
  }

  const chip = (active: boolean) => `chip shrink-0 whitespace-nowrap ${active ? "chip-on" : "chip-off"}`;
  const preview = (
    <QuotePreview
      linkBase={linkBase}
      data={{ customerName: name, companyName: bizName, serviceScope: fullScope, proposedSlot: slot, totalCents, depositCents }}
    />
  );

  return (
    <div className="items-start lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <form onSubmit={submit} className="space-y-5" noValidate aria-label="New quote">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="qq-name" className="label">
              Customer name
            </label>
            <input
              id="qq-name"
              ref={nameRef}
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
              Customer mobile
            </label>
            <PhoneInput id="qq-phone" name="customer_phone" value={phone} onChange={setPhone} error={errors.customer_phone} />
          </div>
        </div>

        <fieldset>
          <legend className="label">Service</legend>
          <div className="chip-scroller">
            {presets.map((p) => (
              <button key={p.name} type="button" className={chip(scope === p.name)} aria-pressed={scope === p.name} onClick={() => pickService(p)}>
                {p.name}
                {p.price_cents > 0 && <span className="ml-1.5 font-normal text-ink-soft tabular-nums">{formatSGD(p.price_cents).replace(".00", "")}</span>}
              </button>
            ))}
          </div>
          <input
            aria-label="Service (type your own)"
            className="input mt-2"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            placeholder="Or type your own, e.g. chemical wash + gas top-up"
            aria-invalid={Boolean(errors.service_scope)}
          />
          {errors.service_scope && <p className="field-error">{errors.service_scope}</p>}
        </fieldset>

        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
          <div>
            <span className="label" id="qq-units-label">
              Units
            </span>
            <div className="flex h-11 items-center rounded-md border border-line bg-surface" role="group" aria-labelledby="qq-units-label">
              <button type="button" className="flex h-11 w-11 items-center justify-center text-ink disabled:opacity-40" aria-label="One fewer unit" disabled={units <= 1} onClick={() => setUnits((u) => clampUnits(u - 1))}>
                <Minus size={18} aria-hidden />
              </button>
              <span className="w-8 text-center font-semibold text-ink tabular-nums" aria-live="polite">
                {units}
              </span>
              <button type="button" className="flex h-11 w-11 items-center justify-center text-ink disabled:opacity-40" aria-label="One more unit" disabled={units >= MAX_UNITS} onClick={() => setUnits((u) => clampUnits(u + 1))}>
                <Plus size={18} aria-hidden />
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="qq-price" className="label">
              {units > 1 ? "Price per unit (S$)" : "Price (S$)"}
            </label>
            <input
              id="qq-price"
              ref={priceRef}
              className="input tabular-nums"
              inputMode="decimal"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="80"
              aria-invalid={Boolean(errors.total)}
            />
          </div>
          {errors.total && <p className="field-error col-span-2 -mt-2">{errors.total}</p>}
          {units > 1 && totalCents && (
            <p className="col-span-2 -mt-1 text-sm text-ink-soft tabular-nums">
              {units} × {formatSGD(unitCents ?? 0)} = <strong className="text-ink">{formatSGD(totalCents)}</strong>
            </p>
          )}
        </div>

        <fieldset>
          <legend className="label">Deposit to lock the slot</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
            <div className="grid grid-cols-4 gap-1 rounded-md bg-ink/5 p-1" role="group" aria-label="Deposit as a percent of the price">
              {DEPOSIT_CHOICES.map((p) => {
                const active = depositOverride === null && percent === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pickPercent(p)}
                    className={`min-h-10 rounded-sm text-sm font-semibold transition-colors ${active ? "bg-surface text-ink shadow-card" : "text-ink-soft hover:text-ink"}`}
                  >
                    {p === 0 ? "None" : `${p}%`}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-ink-soft">S$</span>
              <input
                id="qq-deposit"
                aria-label="Deposit (S$)"
                className="input tabular-nums"
                inputMode="decimal"
                value={deposit}
                onChange={(e) => setDepositOverride(e.target.value)}
                placeholder="0"
                aria-invalid={Boolean(errors.deposit)}
              />
            </div>
          </div>
          {errors.deposit && <p className="field-error">{errors.deposit}</p>}
        </fieldset>

        <fieldset>
          <legend className="label">Slot</legend>
          <div className="chip-scroller">
            {slots.map((p) => (
              <button key={p.label} type="button" className={chip(slot === p.value)} aria-pressed={slot === p.value} onClick={() => setSlot(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          <input
            aria-label="Slot (type your own)"
            className="input mt-2"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            placeholder="Or type, e.g. Sat 20 Dec, 10 AM - 12 PM"
            aria-invalid={Boolean(errors.proposed_slot)}
          />
          {errors.proposed_slot && <p className="field-error">{errors.proposed_slot}</p>}
        </fieldset>

        <details className="group rounded-card border border-line bg-surface lg:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <Eye size={18} aria-hidden className="text-accent-strong" />
            Preview what {name.trim() ? greetingName(name) : "your customer"} sees
            <span className="ml-auto text-sm font-normal text-ink-soft group-open:hidden">Show</span>
            <span className="ml-auto hidden text-sm font-normal text-ink-soft group-open:inline">Hide</span>
          </summary>
          <div className="border-t border-line p-4">{preview}</div>
        </details>

        {message && (
          <p className="rounded-md bg-overdue-soft p-3 text-sm text-overdue" role="alert">
            {message}
          </p>
        )}

        <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-gradient-to-t from-paper via-paper to-paper/0 px-4 pt-3 pb-1 lg:static lg:mx-0 lg:bg-none lg:px-0 lg:pt-0 lg:pb-0">
          <button type="submit" className="btn btn-wa min-h-14 w-full text-base shadow-raised" disabled={pending} aria-busy={pending}>
            {pending ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : <Send size={20} aria-hidden />}
            {pending ? "Saving quote…" : "Send on WhatsApp"}
            {!pending && totalCents ? <span className="font-normal opacity-80 tabular-nums">· {formatSGD(totalCents)}</span> : null}
          </button>
        </div>
      </form>

      <aside className="sticky top-8 hidden lg:block" aria-label="Preview">
        {preview}
      </aside>

      {sheetOpen && (
        <BusinessSheet
          save={actions.saveBusiness}
          initialName={bizName}
          onClose={() => setSheetOpen(false)}
          onSaved={(saved) => {
            setBizName(saved.company_name);
            setNeedsBusiness(!hasBusinessBasics(saved));
            setSheetOpen(false);
            void send(saved.company_name);
          }}
        />
      )}
    </div>
  );
}
