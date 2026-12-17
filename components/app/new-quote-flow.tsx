"use client";

import { CalendarDays, Check, ClipboardPaste, Lock, Minus, Plus, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { BusinessSheet } from "@/components/app/business-sheet";
import { BottomBar } from "@/components/ui/bottom-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { RadioMark } from "@/components/ui/radio";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { StepProgress } from "@/components/ui/step-progress";
import type { Quote } from "@/lib/types";
import { formatMoney, parseDollarsToCents } from "@/lib/money";
import { formatSgPhoneInput, localPart } from "@/lib/phone";
import { clampUnits, MAX_UNITS } from "@/lib/presets";
import { boardBookings, boardDays, isIsoDate, slotKey, SLOT_WINDOWS, WINDOW_INFO, type SlotWindow } from "@/lib/slots";
import { addDaysToDateString, sgDateString } from "@/lib/time";
import { greetingName } from "@/lib/whatsapp";
import { RouteLink, useNavigate } from "./routes";
import { FIELD_STEP, useQuoteDraft, type QuoteDraft, type QuoteDraftOptions } from "./quote-draft";
import { Legend, SlotBoard, type BoardCell } from "./slot-board";

type Step = 1 | 2 | 3 | 4;
const DEPOSIT_CHOICES = [0, 20, 30, 50];
const monthFmt = new Intl.DateTimeFormat("en-SG", { timeZone: "Asia/Singapore", month: "short" });

/** Up to 4 recent customers, newest first, one row per name and number. */
export function pastCustomers(quotes: Pick<Quote, "customer_name" | "customer_phone" | "service_scope" | "sent_at" | "status">[], limit = 4) {
  const seen = new Set<string>();
  const out: { name: string; phone: string; last: string }[] = [];
  for (const q of [...quotes].sort((a, b) => b.sent_at.localeCompare(a.sent_at))) {
    if (q.status === "cancelled") continue;
    const key = `${q.customer_name.trim().toLowerCase()}|${q.customer_phone}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: q.customer_name, phone: q.customer_phone, last: `${q.service_scope}, ${monthFmt.format(new Date(q.sent_at))}` });
    if (out.length === limit) break;
  }
  return out;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** A Singapore mobile number found in copied text ("+65 9123 4567", "91234567"), or null. */
export function phoneFromText(text: string): string | null {
  const m = /(?:\+?65[\s-]?)?\b([3689]\d{3})[\s-]?(\d{4})\b/.exec(text);
  return m ? `${m[1]}${m[2]}` : null;
}

/**
 * New quote in four steps (DESIGN-SPEC section 5): Who, Job, When, Check and send. Full screen on
 * phones with a bottom bar; centred on desktop. Used by /app/new and the demo.
 */
export function NewQuoteFlow({
  draftOptions,
  quotes,
  nowMs,
  upgradeHref,
  canEditPrices = true,
}: {
  draftOptions: QuoteDraftOptions;
  /** Existing quotes: for the board (held and locked slots) and past customers. */
  quotes: Quote[];
  nowMs: number;
  upgradeHref: string;
  canEditPrices?: boolean;
}) {
  const draft = useQuoteDraft(draftOptions);
  const [step, setStep] = useState<Step>(1);
  const navigate = useNavigate();

  function go(s: Step) {
    setStep(s);
    window.scrollTo({ top: 0 });
  }

  function next() {
    if (step < 4 && draft.check(step as 1 | 2 | 3)) go((step + 1) as Step);
  }

  async function send() {
    const res = await draft.send();
    if (!res.ok && res.errors) {
      // Send the contractor back to the first step with a server error.
      const steps = Object.keys(res.errors).map((k) => FIELD_STEP[k] ?? 4);
      if (steps.length) go(Math.min(...steps) as Step);
    }
  }

  if (draft.limitReached) {
    return (
      <Frame>
        <h1 className="text-title font-bold">You have used your 10 free jobs</h1>
        <p className="mt-2 text-sub">Upgrade to keep sending quotes. Your jobs and customer pages keep working either way.</p>
        <BottomBar>
          <a href={upgradeHref} className={buttonClass("primary", "w-full")}>
            Upgrade from S$39 a month
          </a>
          <RouteLink to="home" className={buttonClass("ghost", "w-full")}>
            Back to home
          </RouteLink>
        </BottomBar>
      </Frame>
    );
  }

  if (draft.sent) {
    const s = draft.sent;
    return (
      <Frame>
        <div className="animate-rise flex flex-col gap-4 pt-6" role="status">
          <span className="flex size-16 items-center justify-center rounded-full bg-tint">
            <Check size={30} strokeWidth={2.6} className="text-pine" aria-hidden />
          </span>
          <h1 className="text-title font-bold">Quote ready for {s.name}</h1>
          <p className="text-sub">WhatsApp should have opened with the message. Tap send there.</p>
          {s.depositCents > 0 && (
            <p className="text-sub">
              When {greetingName(s.name)} taps &ldquo;I&apos;ve paid&rdquo; on the quote page, you get an email. Check your bank app, then lock the slot
              from Home.
            </p>
          )}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <a href={s.url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
              <Send size={18} aria-hidden /> Open WhatsApp again
            </a>
            <button
              type="button"
              className={buttonClass("tonal", "w-full")}
              onClick={() => {
                draft.setSent(null);
                go(1);
              }}
            >
              <Plus size={18} aria-hidden /> New quote
            </button>
          </div>
        </div>
        <BottomBar>
          <button type="button" className={buttonClass("primary", "w-full")} onClick={() => navigate("home")}>
            Back to home
          </button>
        </BottomBar>
      </Frame>
    );
  }

  return (
    <Frame>
      <StepProgress step={step} onBack={() => go((step - 1) as Step)} onClose={() => navigate("home")} />
      <div className="mt-7 flex flex-col gap-6">
        {step === 1 && <WhoStep draft={draft} quotes={quotes} onPicked={() => go(2)} />}
        {step === 2 && <JobStep draft={draft} canEditPrices={canEditPrices} />}
        {step === 3 && <WhenStep draft={draft} quotes={quotes} nowMs={nowMs} />}
        {step === 4 && <SendStep draft={draft} onChange={go} />}
        {draft.message && (
          <p className="text-secondary font-medium text-red" role="alert">
            {draft.message}
          </p>
        )}
      </div>

      <BottomBar>
        {step === 2 && (
          <div className="flex items-end justify-between gap-3">
            <span className="min-w-0 truncate text-secondary text-sub">{draft.job || "Pick a job"}</span>
            <span className="text-[26px] leading-none font-bold">{draft.totalCents ? formatMoney(draft.totalCents) : "S$0"}</span>
          </div>
        )}
        {step === 3 && <p className={`truncate text-base ${draft.slot ? "font-bold" : "text-sub"}`}>{draft.slotText || "Pick an open slot"}</p>}
        {step < 4 ? (
          <button type="button" className={buttonClass("primary", "w-full")} onClick={next}>
            Next
          </button>
        ) : (
          <>
            <Button variant="primary" icon={Send} busy={draft.pending} className="w-full" onClick={send}>
              {draft.pending ? "Saving quote…" : "Send on WhatsApp"}
            </Button>
            <p className="text-center text-small text-sub">WhatsApp opens with the message ready. Just tap send.</p>
          </>
        )}
      </BottomBar>

      {draft.businessSheet && (
        <BusinessSheet
          save={draftOptions.actions.saveBusiness}
          initialName={draft.bizName}
          onClose={() => draft.setBusinessSheet(false)}
          onSaved={draft.businessSaved}
        />
      )}
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-xl px-5 pt-4 pb-56 lg:pt-10 lg:pb-12">{children}</main>;
}

function FieldError({ text }: { text?: string }) {
  return text ? <p className="field-error">{text}</p> : null;
}

function WhoStep({ draft, quotes, onPicked }: { draft: QuoteDraft; quotes: Quote[]; onPicked: () => void }) {
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const past = useMemo(() => pastCustomers(quotes), [quotes]);

  async function paste() {
    setPasteNote(null);
    try {
      const text = await navigator.clipboard.readText();
      const found = phoneFromText(text);
      if (found) draft.setPhone(formatSgPhoneInput(found));
      else setPasteNote("No Singapore number in what you copied. Copy the number in WhatsApp, then try again.");
    } catch {
      setPasteNote("Your browser did not allow pasting. Long-press the number box and paste instead.");
    }
  }

  return (
    <>
      <h1 className="text-title font-bold">Who is it for?</h1>
      <div>
        <label htmlFor="nq-name" className="label">
          Customer name
        </label>
        <input
          id="nq-name"
          className="input h-14 text-[18px]"
          value={draft.name}
          onChange={(e) => draft.setName(e.target.value)}
          placeholder="Mrs Tan"
          autoComplete="off"
          aria-invalid={Boolean(draft.errors.customer_name)}
        />
        <FieldError text={draft.errors.customer_name} />
      </div>
      <div>
        <label htmlFor="nq-phone" className="label">
          WhatsApp number
        </label>
        <PhoneInput id="nq-phone" name="customer_phone" size="lg" value={draft.phone} onChange={draft.setPhone} error={draft.errors.customer_phone || undefined} />
        <button type="button" className={buttonClass("tonal", "mt-3 w-full")} onClick={paste}>
          <ClipboardPaste size={18} aria-hidden /> Paste from WhatsApp
        </button>
        {pasteNote && <p className="mt-2 text-secondary text-sub">{pasteNote}</p>}
      </div>
      {past.length > 0 && (
        <section aria-labelledby="nq-past">
          <h2 id="nq-past" className="text-secondary font-medium text-sub">
            Past customers
          </h2>
          <div className="mt-1 flex flex-col">
            {past.map((c) => (
              <button
                key={`${c.name}|${c.phone}`}
                type="button"
                className="flex min-h-[66px] items-center gap-3.5 border-b border-line py-2 text-left hover:bg-mist/60"
                onClick={() => {
                  draft.pickCustomer(c.name, formatSgPhoneInput(localPart(c.phone)));
                  onPicked();
                }}
              >
                <span aria-hidden className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-tint text-secondary font-bold text-pine">
                  {initials(c.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-bold">{c.name}</span>
                  <span className="block truncate text-secondary text-sub">{c.last}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function UnitStepper({ units, onChange }: { units: number; onChange: (n: number) => void }) {
  const btn = "flex h-[42px] w-[46px] items-center justify-center rounded-[10px] bg-surface text-ink disabled:opacity-40";
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Units">
      <button type="button" className={btn} aria-label="One fewer unit" disabled={units <= 1} onClick={() => onChange(clampUnits(units - 1))}>
        <Minus size={18} aria-hidden />
      </button>
      <span className="min-w-10 text-center text-[19px] font-bold" aria-live="polite">
        {units}
      </span>
      <button type="button" className={btn} aria-label="One more unit" disabled={units >= MAX_UNITS} onClick={() => onChange(clampUnits(units + 1))}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

function JobStep({ draft, canEditPrices }: { draft: QuoteDraft; canEditPrices: boolean }) {
  const [sheet, setSheet] = useState(false);
  const [oneName, setOneName] = useState("");
  const [onePrice, setOnePrice] = useState("");
  const [oneError, setOneError] = useState<string | null>(null);

  function addOneOff(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseDollarsToCents(onePrice);
    if (!oneName.trim()) return setOneError("Give the job a name.");
    if (!cents) return setOneError("Enter a price, e.g. 120 or 120.50.");
    draft.addOneOff({ name: oneName.trim().slice(0, 60), priceCents: cents });
    setSheet(false);
  }

  return (
    <>
      <h1 className="text-title font-bold">What&apos;s the job?</h1>
      <div role="radiogroup" aria-label="Job" className="-mx-5 flex flex-col lg:mx-0">
        {draft.services.map((s, i) => {
          const on = draft.serviceIndex === i;
          return (
            <div key={`${s.name}-${i}`} className={`${i > 0 ? "border-t border-line" : ""} ${on ? "bg-mist" : ""} lg:rounded-btn`}>
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => draft.pickService(i)}
                className="flex min-h-15 w-full items-center gap-3.5 px-5 text-left"
              >
                <RadioMark checked={on} />
                <span className={`min-w-0 flex-1 text-body ${on ? "font-bold" : "font-medium"}`}>{s.name}</span>
                <span className="shrink-0 text-base text-sub">
                  {s.oneOff ? `${formatMoney(s.priceCents)}, this quote only` : s.priceCents > 0 ? `${formatMoney(s.priceCents)} / unit` : "Your price"}
                </span>
              </button>
              {on && !draft.ownPriced && (
                <div className="flex items-center justify-between gap-3 px-5 pb-3">
                  <span className="text-secondary text-sub">Units</span>
                  <UnitStepper units={draft.units} onChange={draft.setUnits} />
                </div>
              )}
              {on && draft.ownPriced && (
                <div className="px-5 pb-4">
                  <label htmlFor="nq-own-price" className="label">
                    Your price for this job (S$)
                  </label>
                  <input
                    id="nq-own-price"
                    className="input bg-surface"
                    inputMode="decimal"
                    value={draft.ownPrice}
                    onChange={(e) => draft.setOwnPrice(e.target.value)}
                    placeholder="e.g. 450"
                    aria-invalid={Boolean(draft.errors.total)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <FieldError text={draft.errors.service_scope || draft.errors.total} />
      <button
        type="button"
        className={buttonClass("tonal", "min-h-13 w-full")}
        onClick={() => {
          setOneName("");
          setOnePrice("");
          setOneError(null);
          setSheet(true);
        }}
      >
        <Plus size={18} aria-hidden /> Something else
      </button>
      <p className="text-small text-sub">
        Prices come from your price list.{" "}
        {canEditPrices && (
          <RouteLink to="settings" className="font-bold text-pine underline-offset-2 hover:underline">
            Change them in Settings
          </RouteLink>
        )}
      </p>

      {sheet && (
        <Sheet title="Something else" onClose={() => setSheet(false)}>
          <form onSubmit={addOneOff} className="flex flex-col gap-4" noValidate>
            <div>
              <label htmlFor="nq-one-name" className="label">
                Name
              </label>
              <input id="nq-one-name" className="input" value={oneName} onChange={(e) => setOneName(e.target.value)} placeholder="e.g. Replace drain pipe" autoFocus />
            </div>
            <div>
              <label htmlFor="nq-one-price" className="label">
                Price per unit (S$)
              </label>
              <input id="nq-one-price" className="input" inputMode="decimal" value={onePrice} onChange={(e) => setOnePrice(e.target.value)} placeholder="e.g. 60" />
            </div>
            <p className="text-small text-sub">For this quote only. Your price list stays as it is.</p>
            {oneError && (
              <p className="field-error mt-0" role="alert">
                {oneError}
              </p>
            )}
            <button type="submit" className={buttonClass("primary", "w-full")}>
              Add to quote
            </button>
            <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setSheet(false)}>
              Cancel
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}

function WhenStep({ draft, quotes, nowMs }: { draft: QuoteDraft; quotes: Quote[]; nowMs: number }) {
  const days = useMemo(() => boardDays(new Date(nowMs)), [nowMs]);
  const cells = useMemo(() => {
    const m = new Map<string, BoardCell>();
    for (const [k, b] of boardBookings(quotes, days)) m.set(k, { state: b.state, name: b.quote.customer_name });
    return m;
  }, [quotes, days]);
  const [sheet, setSheet] = useState(false);
  const today = sgDateString(new Date(nowMs));
  const [otherDate, setOtherDate] = useState(addDaysToDateString(today, 1));
  const [otherWindow, setOtherWindow] = useState<SlotWindow>("am");
  const offBoard = draft.slot && !days.includes(draft.slot.date);
  const who = draft.name.trim() ? greetingName(draft.name) : "Your customer";

  return (
    <>
      <h1 className="text-title font-bold">When can you go?</h1>
      <SlotBoard
        layout="rows"
        days={days}
        cells={cells}
        picked={draft.slot ? slotKey(draft.slot) : null}
        onPick={draft.setSlot}
        canPickHeld
        pickMode
        label="Pick a slot"
      />
      <Legend />
      {offBoard && <p className="text-base font-bold">Chosen: {draft.slotText}</p>}
      <FieldError text={draft.errors.proposed_slot} />
      <button type="button" className={buttonClass("tonal", "min-h-[50px] w-full")} onClick={() => setSheet(true)}>
        <CalendarDays size={18} aria-hidden /> Other day
      </button>
      <p className="flex gap-2.5 text-secondary text-sub">
        <Lock size={18} className="mt-0.5 shrink-0 text-pine" aria-hidden />
        {draft.depositCents > 0
          ? `${who} locks this slot by paying the deposit. Until then, it shows as held on your board.`
          : `${who} confirms this slot on the quote page. Until then, it shows as held on your board.`}
      </p>

      {sheet && (
        <Sheet title="Pick another day" onClose={() => setSheet(false)}>
          <div>
            <label htmlFor="nq-other-date" className="label">
              Day
            </label>
            <input id="nq-other-date" type="date" className="input" min={today} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} />
          </div>
          <div>
            <p className="label" id="nq-other-time">
              Time
            </p>
            <Segmented
              labelledBy="nq-other-time"
              value={otherWindow}
              onChange={setOtherWindow}
              options={SLOT_WINDOWS.map((w) => ({ value: w, label: WINDOW_INFO[w].range }))}
            />
          </div>
          <button
            type="button"
            className={buttonClass("primary", "w-full")}
            disabled={!isIsoDate(otherDate) || otherDate < today}
            onClick={() => {
              draft.setSlot({ date: otherDate, window: otherWindow });
              setSheet(false);
            }}
          >
            Use this slot
          </button>
        </Sheet>
      )}
    </>
  );
}

function SendStep({ draft, onChange }: { draft: QuoteDraft; onChange: (s: Step) => void }) {
  const [depositSheet, setDepositSheet] = useState(false);
  const who = greetingName(draft.name);
  const rows: { label: string; value: string; step: Step | "deposit" }[] = [
    { label: "Customer", value: `${draft.name.trim()}, +65 ${draft.phone}`, step: 1 },
    { label: "Job", value: `${draft.job}, ${draft.totalCents ? formatMoney(draft.totalCents) : ""}`, step: 2 },
    { label: "Slot", value: draft.slotText, step: 3 },
    {
      label: draft.percent > 0 ? `Deposit (${draft.percent}%)` : "Deposit",
      value: draft.depositCents > 0 ? formatMoney(draft.depositCents) : "None",
      step: "deposit",
    },
  ];

  return (
    <>
      <h1 className="text-title font-bold">Check and send</h1>
      <div className="panel flex flex-col gap-2.5">
        <span className="text-secondary text-sub">{who} will get</span>
        <p className="rounded-[14px_14px_4px_14px] bg-bubble px-3.5 py-3 text-base leading-normal whitespace-pre-line text-ink">
          {draft.preview("").trimEnd()}
          {"\n"}
          <span className="text-[#0B63C4] underline">slotlocksg.com/q/…</span>
        </p>
      </div>
      <dl className="flex flex-col">
        {rows.map((r) => (
          <div key={r.label} className="flex min-h-16 items-center gap-3 border-b border-line py-2">
            <div className="min-w-0 flex-1">
              <dt className="text-small text-sub">{r.label}</dt>
              <dd className="text-body font-bold break-words">{r.value}</dd>
            </div>
            <button
              type="button"
              className="min-h-11 shrink-0 px-1 text-base font-bold text-pine hover:underline"
              aria-label={`Change ${r.label.toLowerCase()}`}
              onClick={() => (r.step === "deposit" ? setDepositSheet(true) : onChange(r.step))}
            >
              Change
            </button>
          </div>
        ))}
      </dl>

      {depositSheet && (
        <Sheet title="Deposit to lock the slot" onClose={() => setDepositSheet(false)}>
          <Segmented
            label="Deposit as a percent of the price"
            value={draft.percent}
            onChange={draft.setPercent}
            options={DEPOSIT_CHOICES.map((p) => ({ value: p, label: p === 0 ? "None" : `${p}%` }))}
          />
          <p className="text-base text-sub">
            {draft.depositCents > 0 && draft.totalCents
              ? `${formatMoney(draft.depositCents)} of ${formatMoney(draft.totalCents)}. The rest is paid after the job.`
              : "No deposit. The customer confirms the slot on the quote page."}
          </p>
          <button type="button" className={buttonClass("primary", "w-full")} onClick={() => setDepositSheet(false)}>
            Done
          </button>
        </Sheet>
      )}
    </>
  );
}
