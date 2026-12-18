"use client";

import { CalendarDays, Check, ClipboardPaste, Lock, Minus, MoreHorizontal, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { BusinessSheet } from "@/components/app/business-sheet";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useI18n, useT } from "@/components/i18n/provider";
import { BottomBar } from "@/components/ui/bottom-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { RadioMark } from "@/components/ui/radio";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { StepProgress } from "@/components/ui/step-progress";
import { Toast, type ToastData } from "@/components/ui/toast";
import type { Quote } from "@/lib/types";
import { centsToInputString, formatMoney, parseDollarsToCents } from "@/lib/money";
import { formatSgPhoneInput, localPart } from "@/lib/phone";
import { clampUnits, MAX_PRESET_NAME, MAX_PRESETS, MAX_UNITS } from "@/lib/presets";
import { serviceName, type Lang } from "@/lib/i18n";
import { monthShort } from "@/lib/i18n/dates";
import { boardBookings, boardDays, isIsoDate, slotKey, SLOT_WINDOWS, windowInfo, type SlotWindow } from "@/lib/slots";
import { addDaysToDateString, sgDateString } from "@/lib/time";
import { greetingName } from "@/lib/whatsapp";
import { RouteLink, useNavigate } from "./routes";
import { FIELD_STEP, useQuoteDraft, type QuoteDraft, type QuoteDraftOptions } from "./quote-draft";
import { Legend, SlotBoard, type BoardCell } from "./slot-board";

type Step = 1 | 2 | 3 | 4;
const DEPOSIT_CHOICES = [0, 20, 30, 50];
/** Up to 4 recent customers, newest first, one row per name and number. */
export function pastCustomers(quotes: Pick<Quote, "customer_name" | "customer_phone" | "service_scope" | "sent_at" | "status">[], limit = 4, lang: Lang = "en") {
  const seen = new Set<string>();
  const out: { name: string; phone: string; last: string }[] = [];
  for (const q of [...quotes].sort((a, b) => b.sent_at.localeCompare(a.sent_at))) {
    if (q.status === "cancelled") continue;
    const key = `${q.customer_name.trim().toLowerCase()}|${q.customer_phone}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: q.customer_name, phone: q.customer_phone, last: `${q.service_scope}${lang === "zh" ? "，" : ", "}${monthShort(q.sent_at, lang)}` });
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
  const t = useT();
  const n = t.newq;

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
        <h1 className="text-title font-bold">{n.limitTitle}</h1>
        <p className="mt-2 text-sub">{n.limitBody}</p>
        <BottomBar>
          <a href={upgradeHref} className={buttonClass("primary", "w-full")}>
            {n.upgradeFrom}
          </a>
          <RouteLink to="home" className={buttonClass("ghost", "w-full")}>
            {n.backHome}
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
          <h1 className="text-title font-bold">{n.readyFor(s.name)}</h1>
          <p className="text-sub">{n.waOpened}</p>
          {s.depositCents > 0 && <p className="text-sub">{n.whenPaid(greetingName(s.name))}</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <a href={s.url} target="_blank" rel="noopener noreferrer" className={buttonClass("tonal", "w-full")}>
              <Send size={18} aria-hidden /> {n.openAgain}
            </a>
            <button
              type="button"
              className={buttonClass("tonal", "w-full")}
              onClick={() => {
                draft.setSent(null);
                go(1);
              }}
            >
              <Plus size={18} aria-hidden /> {t.nav.newQuote}
            </button>
          </div>
        </div>
        <BottomBar>
          <button type="button" className={buttonClass("primary", "w-full")} onClick={() => navigate("home")}>
            {n.backHome}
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
            <span className="min-w-0 truncate text-secondary text-sub">{draft.job || n.pickJob}</span>
            <span className="text-[26px] leading-none font-bold tabular-nums">{draft.totalCents ? formatMoney(draft.totalCents) : "S$0"}</span>
          </div>
        )}
        {step === 3 && <p className={`truncate text-base ${draft.slot ? "font-bold" : "text-sub"}`}>{draft.slotText || n.pickOpenSlot}</p>}
        {step < 4 ? (
          <button type="button" className={buttonClass("primary", "w-full")} onClick={next}>
            {t.common.next}
          </button>
        ) : (
          <>
            <Button variant="primary" icon={Send} busy={draft.pending} className="w-full" onClick={send}>
              {draft.pending ? n.savingQuote : n.sendWA}
            </Button>
            <p className="text-center text-small text-sub">{n.sendNote}</p>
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
  const { lang, t } = useI18n();
  const n = t.newq;
  const past = useMemo(() => pastCustomers(quotes, 4, lang), [quotes, lang]);

  async function paste() {
    setPasteNote(null);
    try {
      const text = await navigator.clipboard.readText();
      const found = phoneFromText(text);
      if (found) draft.setPhone(formatSgPhoneInput(found));
      else setPasteNote(n.pasteNone);
    } catch {
      setPasteNote(n.pasteBlocked);
    }
  }

  return (
    <>
      <h1 className="text-title font-bold">{n.whoTitle}</h1>
      <div>
        <label htmlFor="nq-name" className="label">
          {n.nameLabel}
        </label>
        <input
          id="nq-name"
          className="input h-14 text-[18px]"
          value={draft.name}
          onChange={(e) => draft.setName(e.target.value)}
          placeholder={n.namePh}
          autoComplete="off"
          aria-invalid={Boolean(draft.errors.customer_name)}
        />
        <FieldError text={draft.errors.customer_name} />
      </div>
      <div>
        <label htmlFor="nq-phone" className="label">
          {n.phoneLabel}
        </label>
        <PhoneInput id="nq-phone" name="customer_phone" size="lg" value={draft.phone} onChange={draft.setPhone} error={draft.errors.customer_phone || undefined} />
        <button type="button" className={buttonClass("tonal", "mt-3 w-full")} onClick={paste}>
          <ClipboardPaste size={18} aria-hidden /> {n.paste}
        </button>
        {pasteNote && <p className="mt-2 text-secondary text-sub">{pasteNote}</p>}
      </div>
      {past.length > 0 && (
        <section aria-labelledby="nq-past">
          <h2 id="nq-past" className="text-secondary font-medium text-sub">
            {n.past}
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
  const t = useT();
  const btn = "flex h-[42px] w-[46px] items-center justify-center rounded-[10px] bg-surface text-ink disabled:opacity-40";
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t.newq.units}>
      <button type="button" className={btn} aria-label={t.newq.fewer} disabled={units <= 1} onClick={() => onChange(clampUnits(units - 1))}>
        <Minus size={18} aria-hidden />
      </button>
      <span className="min-w-10 text-center text-[19px] font-bold" aria-live="polite">
        {units}
      </span>
      <button type="button" className={btn} aria-label={t.newq.more} disabled={units >= MAX_UNITS} onClick={() => onChange(clampUnits(units + 1))}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

function JobStep({ draft, canEditPrices }: { draft: QuoteDraft; canEditPrices: boolean }) {
  const [sheet, setSheet] = useState(false);
  const [oneName, setOneName] = useState("");
  const [onePrice, setOnePrice] = useState("");
  const [oneSave, setOneSave] = useState(true);
  const [oneError, setOneError] = useState<string | null>(null);
  /** The ⋯ menu, then "Edit name or price", for one service on the list. */
  const [menu, setMenu] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const { lang, t } = useI18n();
  const n = t.newq;
  const listFull = draft.presets.length >= MAX_PRESETS;

  function addOneOff(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseDollarsToCents(onePrice);
    const save = oneSave && !listFull;
    if (!oneName.trim()) return setOneError(n.giveName);
    if (!cents) return setOneError(n.enterPrice);
    if (save && draft.nameTaken(oneName)) return setOneError(n.nameTaken);
    draft.addOneOff({ name: oneName.trim().slice(0, save ? MAX_PRESET_NAME : 60), priceCents: cents }, save);
    setSheet(false);
  }

  function openEdit(i: number) {
    const p = draft.presets[i];
    setMenu(null);
    setEditing(i);
    setEditName(p.name);
    setEditPrice(p.price_cents > 0 ? centsToInputString(p.price_cents) : "");
    setEditError(null);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (editing === null) return;
    const name = editName.trim().replace(/\s+/g, " ");
    const cents = editPrice.trim() === "" ? 0 : parseDollarsToCents(editPrice);
    if (!name) return setEditError(n.giveName);
    if (cents === null) return setEditError(n.enterPrice);
    if (draft.nameTaken(name, editing)) return setEditError(n.nameTaken);
    setEditing(null);
    await draft.editPreset(editing, { name, price_cents: cents });
  }

  function remove(i: number) {
    setMenu(null);
    const r = draft.removePreset(i);
    if (!r) return;
    // No confirm dialog: the toast offers Undo (DESIGN-SPEC section 5).
    setToast({ message: n.removed(serviceName(r.item.name, lang)), actionLabel: n.undo, onAction: () => draft.restorePreset(r.index, r.item) });
  }

  return (
    <>
      <h1 className="text-title font-bold">{n.jobTitle}</h1>
      <div role="radiogroup" aria-label={n.job} className="-mx-5 flex flex-col lg:mx-0">
        {draft.services.map((s, i) => {
          const on = draft.serviceIndex === i;
          const label = serviceName(s.name, lang);
          return (
            <div key={`${s.name}-${i}`} className={`${i > 0 ? "border-t border-line" : ""} ${on ? "bg-mist" : ""} lg:rounded-btn`}>
              <div className="flex items-center pr-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => draft.pickService(i)}
                  className="flex min-h-15 min-w-0 flex-1 items-center gap-3.5 pl-5 text-left"
                >
                  <RadioMark checked={on} />
                  <span className={`min-w-0 flex-1 text-body ${on ? "font-bold" : "font-medium"}`}>{label}</span>
                  <span className="shrink-0 text-right text-base text-sub">
                    {s.oneOff ? n.oneOffPrice(formatMoney(s.priceCents)) : s.priceCents > 0 ? n.perUnit(formatMoney(s.priceCents)) : n.yourPrice}
                  </span>
                </button>
                {s.oneOff ? (
                  <span aria-hidden className="w-11 shrink-0" />
                ) : (
                  <button
                    type="button"
                    className="ml-1 flex size-11 shrink-0 items-center justify-center rounded-full text-sub hover:bg-mist hover:text-ink"
                    aria-label={n.itemMenu(label)}
                    onClick={() => setMenu(i)}
                  >
                    <MoreHorizontal size={20} aria-hidden />
                  </button>
                )}
              </div>
              {on && !draft.ownPriced && (
                <div className="flex items-center justify-between gap-3 px-5 pb-3">
                  <span className="text-secondary text-sub">{n.units}</span>
                  <UnitStepper units={draft.units} onChange={draft.setUnits} />
                </div>
              )}
              {on && draft.ownPriced && (
                <div className="px-5 pb-4">
                  <label htmlFor="nq-own-price" className="label">
                    {n.ownPriceLabel}
                  </label>
                  <input
                    id="nq-own-price"
                    className="input bg-surface"
                    inputMode="decimal"
                    value={draft.ownPrice}
                    onChange={(e) => draft.setOwnPrice(e.target.value)}
                    placeholder={n.ownPricePh}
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
          setOneSave(!listFull);
          setOneError(null);
          setSheet(true);
        }}
      >
        <Plus size={18} aria-hidden /> {n.somethingElse}
      </button>
      <p className="text-small text-sub">
        {n.priceNote}{" "}
        {canEditPrices && (
          <RouteLink to="settings" className="font-bold text-pine underline-offset-2 hover:underline">
            {n.changeInSettings}
          </RouteLink>
        )}
      </p>

      {menu !== null && draft.presets[menu] && (
        <Sheet title={serviceName(draft.presets[menu].name, lang)} onClose={() => setMenu(null)}>
          <div className="flex flex-col">
            <button type="button" className="flex min-h-[58px] items-center gap-3.5 border-b border-line text-left text-body font-medium" onClick={() => openEdit(menu)}>
              <Pencil size={22} aria-hidden /> {n.editItem}
            </button>
            <button
              type="button"
              className="flex min-h-[58px] items-center gap-3.5 text-left text-body font-medium text-red disabled:text-sub"
              disabled={draft.presets.length <= 1}
              onClick={() => remove(menu)}
            >
              <Trash2 size={22} aria-hidden /> {n.removeItem}
            </button>
            {draft.presets.length <= 1 && <p className="text-secondary text-sub">{n.lastItem}</p>}
          </div>
        </Sheet>
      )}

      {editing !== null && (
        <Sheet title={n.editItem} onClose={() => setEditing(null)}>
          <form onSubmit={saveEdit} className="flex flex-col gap-4" noValidate>
            <div>
              <label htmlFor="nq-edit-name" className="label">
                {n.oneName}
              </label>
              <input id="nq-edit-name" className="input" value={editName} maxLength={MAX_PRESET_NAME} onChange={(e) => setEditName(e.target.value)} autoFocus />
            </div>
            <div>
              <label htmlFor="nq-edit-price" className="label">
                {n.onePrice}
              </label>
              <input id="nq-edit-price" className="input" inputMode="decimal" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} placeholder={n.yourPrice} />
              <p className="mt-1 text-small text-sub">{n.editPriceNote}</p>
            </div>
            {editError && (
              <p className="field-error mt-0" role="alert">
                {editError}
              </p>
            )}
            <button type="submit" className={buttonClass("primary", "w-full")}>
              {n.save}
            </button>
            <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setEditing(null)}>
              {t.common.cancel}
            </button>
          </form>
        </Sheet>
      )}

      {sheet && (
        <Sheet title={n.somethingElse} onClose={() => setSheet(false)}>
          <form onSubmit={addOneOff} className="flex flex-col gap-4" noValidate>
            <div>
              <label htmlFor="nq-one-name" className="label">
                {n.oneName}
              </label>
              <input
                id="nq-one-name"
                className="input"
                value={oneName}
                maxLength={oneSave && !listFull ? MAX_PRESET_NAME : 60}
                onChange={(e) => setOneName(e.target.value)}
                placeholder={n.oneNamePh}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="nq-one-price" className="label">
                {n.onePrice}
              </label>
              <input id="nq-one-price" className="input" inputMode="decimal" value={onePrice} onChange={(e) => setOnePrice(e.target.value)} placeholder={n.onePricePh} />
            </div>
            <label className={`flex min-h-12 items-center gap-3 ${listFull ? "opacity-60" : "cursor-pointer"}`}>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-bold">{n.saveToList}</span>
                <span className="block text-small text-sub">{listFull ? n.listFull(MAX_PRESETS) : oneSave ? n.saveToListNote : n.thisQuoteOnly}</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="switch shrink-0"
                checked={oneSave && !listFull}
                disabled={listFull}
                onChange={(e) => setOneSave(e.target.checked)}
              />
            </label>
            {oneError && (
              <p className="field-error mt-0" role="alert">
                {oneError}
              </p>
            )}
            <button type="submit" className={buttonClass("primary", "w-full")}>
              {n.addToQuote}
            </button>
            <button type="button" className={buttonClass("ghost", "w-full")} onClick={() => setSheet(false)}>
              {t.common.cancel}
            </button>
          </form>
        </Sheet>
      )}
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

function WhenStep({ draft, quotes, nowMs }: { draft: QuoteDraft; quotes: Quote[]; nowMs: number }) {
  const days = useMemo(() => boardDays(new Date(nowMs)), [nowMs]);
  const cells = useMemo(() => {
    const m = new Map<string, BoardCell>();
    // Held and locked slots (the same rule as the database's reslot_quote) cannot be picked.
    for (const [k, b] of boardBookings(quotes, days, new Date(nowMs))) m.set(k, { state: b.state, name: b.quote.customer_name });
    return m;
  }, [quotes, days, nowMs]);
  const [sheet, setSheet] = useState(false);
  const today = sgDateString(new Date(nowMs));
  const [otherDate, setOtherDate] = useState(addDaysToDateString(today, 1));
  const [otherWindow, setOtherWindow] = useState<SlotWindow>("am");
  const offBoard = draft.slot && !days.includes(draft.slot.date);
  const { lang, t } = useI18n();
  const n = t.newq;
  const who = draft.name.trim() ? greetingName(draft.name) : n.yourCustomer;

  return (
    <>
      <h1 className="text-title font-bold">{n.whenTitle}</h1>
      <SlotBoard
        layout="rows"
        days={days}
        cells={cells}
        picked={draft.slot ? slotKey(draft.slot) : null}
        onPick={draft.setSlot}
        pickMode
        label={t.board.pickSlot}
      />
      <Legend />
      {offBoard && <p className="text-base font-bold">{n.chosen(draft.slotText)}</p>}
      <FieldError text={draft.errors.proposed_slot} />
      <button type="button" className={buttonClass("tonal", "min-h-[50px] w-full")} onClick={() => setSheet(true)}>
        <CalendarDays size={18} aria-hidden /> {n.otherDay}
      </button>
      <p className="flex gap-2.5 text-secondary text-sub">
        <Lock size={18} className="mt-0.5 shrink-0 text-pine" aria-hidden />
        {draft.depositCents > 0 ? n.lockNoteDeposit(who) : n.lockNoteNone(who)}
      </p>

      {sheet && (
        <Sheet title={n.pickAnotherDay} onClose={() => setSheet(false)}>
          <div>
            <label htmlFor="nq-other-date" className="label">
              {n.day}
            </label>
            <input id="nq-other-date" type="date" className="input" min={today} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} />
          </div>
          <div>
            <p className="label" id="nq-other-time">
              {n.time}
            </p>
            <Segmented
              labelledBy="nq-other-time"
              value={otherWindow}
              onChange={setOtherWindow}
              options={SLOT_WINDOWS.map((w) => ({ value: w, label: windowInfo(w, lang).range }))}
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
            {n.useSlot}
          </button>
        </Sheet>
      )}
    </>
  );
}

function SendStep({ draft, onChange }: { draft: QuoteDraft; onChange: (s: Step) => void }) {
  const [depositSheet, setDepositSheet] = useState(false);
  const { lang, t } = useI18n();
  const n = t.newq;
  const comma = lang === "zh" ? "，" : ", ";
  const who = greetingName(draft.name);
  const rows: { label: string; value: string; step: Step | "deposit" }[] = [
    { label: n.rowCustomer, value: `${draft.name.trim()}${comma}+65 ${draft.phone}`, step: 1 },
    { label: n.rowJob, value: `${draft.job}${comma}${draft.totalCents ? formatMoney(draft.totalCents) : ""}`, step: 2 },
    { label: n.rowSlot, value: draft.slotText, step: 3 },
    {
      label: draft.percent > 0 ? n.rowDepositPct(draft.percent) : n.rowDeposit,
      value: draft.depositCents > 0 ? formatMoney(draft.depositCents) : t.common.none,
      step: "deposit",
    },
  ];

  return (
    <>
      <h1 className="text-title font-bold">{n.sendTitle}</h1>
      <div className="flex flex-col gap-2">
        <span className="text-secondary font-medium text-sub" id="nq-cust-lang">
          {n.custLang}
        </span>
        <LanguageSwitch layout="row" value={draft.customerLang} onChange={draft.setCustomerLang} label={n.custLang} />
      </div>
      <div className="panel flex flex-col gap-2.5">
        <span className="text-secondary text-sub">{n.theyGet(who)}</span>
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
              aria-label={n.changeAria(r.label)}
              onClick={() => (r.step === "deposit" ? setDepositSheet(true) : onChange(r.step))}
            >
              {t.common.change}
            </button>
          </div>
        ))}
      </dl>

      {depositSheet && (
        <Sheet title={n.depositSheet} onClose={() => setDepositSheet(false)}>
          <Segmented
            label={n.depositAria}
            value={draft.percent}
            onChange={draft.setPercent}
            options={DEPOSIT_CHOICES.map((p) => ({ value: p, label: p === 0 ? t.common.none : `${p}%` }))}
          />
          <p className="text-base text-sub">
            {draft.depositCents > 0 && draft.totalCents ? n.depositOf(formatMoney(draft.depositCents), formatMoney(draft.totalCents)) : n.noDeposit}
          </p>
          <button type="button" className={buttonClass("primary", "w-full")} onClick={() => setDepositSheet(false)}>
            {t.common.done}
          </button>
        </Sheet>
      )}
    </>
  );
}
