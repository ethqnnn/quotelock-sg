"use client";

import { useState } from "react";
import { useI18n } from "@/components/i18n/provider";
import { hasBusinessBasics, type BusinessBasics } from "@/lib/business";
import type { DashboardActions } from "@/lib/dashboard-types";
import { centsToInputString, parseDollarsToCents } from "@/lib/money";
import { isValidSgPhone } from "@/lib/phone";
import { depositForPercent, jobText, MAX_PRESETS, totalForUnits, type ServicePreset } from "@/lib/presets";
import { serverErrors, serverText, serviceName, type Lang } from "@/lib/i18n";
import { quoteSlotText, slotLabel, type Slot } from "@/lib/slots";
import type { Quote } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";
import { quoteMessage, waLink } from "@/lib/whatsapp";
import { dict } from "@/lib/i18n";

const dictFor = (l: Lang) => dict(l).wa;

export interface DraftService {
  name: string;
  /** Price per unit in cents; 0 means "your price", typed per quote. */
  priceCents: number;
  /** "Something else" with "Save to my price list" off: for this quote only. */
  oneOff?: boolean;
}

export interface SentQuote {
  url: string;
  name: string;
  depositCents: number;
}

/** Which step of the new-quote flow owns each field, so a server error sends the contractor back there. */
export const FIELD_STEP: Record<string, number> = {
  customer_name: 1,
  customer_phone: 1,
  service_scope: 2,
  total: 2,
  proposed_slot: 3,
  deposit: 4,
};

export interface QuoteDraftOptions {
  actions: DashboardActions;
  companyName: string;
  presets: ServicePreset[];
  depositPercent: number;
  needsBusiness: boolean;
  linkBase: string;
  initialSlot?: Slot | null;
  limitReached?: boolean;
  onCreated?: (q: Quote) => void;
}

/**
 * Everything a quote being written needs, shared by the four-step flow (phones, /app/new) and the
 * desktop Quick quote panel: fields, the totals and deposit, the message preview, and sending.
 */
export function useQuoteDraft(o: QuoteDraftOptions) {
  const { lang, t } = useI18n();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [oneOff, setOneOff] = useState<DraftService | null>(null);
  /** The price list, editable from New quote (⋯ menu, "Something else"); saved through actions.savePresets. */
  const [presets, setPresets] = useState<ServicePreset[]>(o.presets);
  const [serviceIndex, setServiceIndex] = useState<number | null>(null);
  const [units, setUnits] = useState(1);
  const [ownPrice, setOwnPrice] = useState("");
  const [slot, setSlot] = useState<Slot | null>(o.initialSlot ?? null);
  const [percent, setPercent] = useState(o.depositPercent);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState<SentQuote | null>(null);
  const [limitReached, setLimitReached] = useState(Boolean(o.limitReached));
  const [needsBusiness, setNeedsBusiness] = useState(o.needsBusiness);
  const [businessSheet, setBusinessSheet] = useState(false);
  const [bizName, setBizName] = useState(o.companyName);
  /** The WhatsApp message and the customer page's language. Starts as the app's. */
  const [customerLang, setCustomerLang] = useState<Lang>(lang);

  const services: DraftService[] = [...presets.map((p) => ({ name: p.name, priceCents: p.price_cents })), ...(oneOff ? [oneOff] : [])];
  const service = serviceIndex !== null ? (services[serviceIndex] ?? null) : null;
  /** "Your price" services are priced per quote and always one unit. */
  const ownPriced = Boolean(service && service.priceCents === 0);
  const unitCount = ownPriced ? 1 : units;
  const unitCents = service ? (ownPriced ? parseDollarsToCents(ownPrice) : service.priceCents) : null;
  const totalCents = totalForUnits(unitCents, unitCount);
  const depositCents = totalCents ? depositForPercent(totalCents, percent) : 0;
  /** For the contractor's screens, in the app's language. */
  const job = service ? jobText(serviceName(service.name, lang), unitCount, lang) : "";
  const slotText = slot ? slotLabel(slot, lang) : "";
  /** What the customer reads (and what is saved as the job): in the customer's language. */
  const customerJob = service ? jobText(serviceName(service.name, customerLang), unitCount, customerLang) : "";

  function preview(link: string): string {
    const w = dictFor(customerLang);
    return quoteMessage(
      {
        customerName: name.trim() || w.there,
        companyName: bizName || w.yourBusiness,
        job: customerJob || w.yourJob,
        slot: slot ? slotLabel(slot, customerLang) : w.toBeAgreed,
        totalCents: totalCents ?? 0,
        depositCents,
        link,
      },
      customerLang,
    );
  }

  /** A past customer: their details are already valid, so no check is needed. */
  function pickCustomer(customerName: string, customerPhone: string) {
    setName(customerName);
    setPhone(customerPhone);
    setErrors({});
  }

  function pickService(i: number) {
    if (i !== serviceIndex) setUnits(1);
    setServiceIndex(i);
    setErrors((e) => ({ ...e, service_scope: "", total: "" }));
  }

  /** Saves the list; on failure puts the old one back and says so. */
  async function saveList(next: ServicePreset[], before: ServicePreset[]): Promise<boolean> {
    setPresets(next);
    setMessage(null);
    try {
      const res = await o.actions.savePresets(next);
      if (res.ok) return true;
      setMessage(serverText(t, res.message));
    } catch {
      setMessage(t.common.offline);
    }
    setPresets(before);
    return false;
  }

  /** True when another service on the list already has this name (case and spaces ignored). */
  function nameTaken(name: string, except: number | null = null): boolean {
    const n = name.trim().replace(/\s+/g, " ").toLowerCase();
    return presets.some((p, i) => i !== except && p.name.toLowerCase() === n);
  }

  function editPreset(i: number, next: ServicePreset): Promise<boolean> {
    return saveList(
      presets.map((p, j) => (j === i ? next : p)),
      presets,
    );
  }

  /** Removes a service; the caller offers Undo with restorePreset. */
  function removePreset(i: number): { item: ServicePreset; index: number; ok: Promise<boolean> } | null {
    if (presets.length <= 1 || !presets[i]) return null;
    const item = presets[i];
    const before = presets;
    setServiceIndex((s) => (s === null ? s : s === i ? null : s > i ? s - 1 : s));
    return { item, index: i, ok: saveList(presets.filter((_, j) => j !== i), before) };
  }

  function restorePreset(index: number, item: ServicePreset) {
    if (presets.length >= MAX_PRESETS || nameTaken(item.name)) return;
    const next = [...presets.slice(0, index), item, ...presets.slice(index)];
    setServiceIndex((s) => (s !== null && s >= index ? s + 1 : s));
    void saveList(next, presets);
  }

  /** "Something else": saved to the price list (and picked), or for this quote only. */
  function addOneOff(s: DraftService, save = false) {
    setUnits(1);
    if (save && presets.length < MAX_PRESETS && !nameTaken(s.name)) {
      const next = [...presets, { name: s.name.trim().replace(/\s+/g, " "), price_cents: s.priceCents }];
      setServiceIndex(presets.length);
      // Not saved (offline, or the list changed meanwhile): keep it on this quote as a one-off.
      void saveList(next, presets).then((ok) => {
        if (!ok) {
          setOneOff({ ...s, oneOff: true });
          setServiceIndex(presets.length);
        }
      });
      return;
    }
    setOneOff({ ...s, oneOff: true });
    setServiceIndex(presets.length);
  }

  /** Client-side checks for one step (or all three); returns true when it can be left. */
  function check(step: 1 | 2 | 3 | "all"): boolean {
    const e: FieldErrors = {};
    if (step === 1 || step === "all") {
      if (!name.trim()) e.customer_name = t.newq.errName;
      if (!isValidSgPhone(phone.replace(/\D/g, ""))) e.customer_phone = t.newq.errPhone;
    }
    if (step === 2 || step === "all") {
      if (!service) e.service_scope = t.newq.errJob;
      else if (!totalCents) e.total = ownPriced ? t.newq.errOwnPrice : t.newq.errNoPrice;
    }
    if ((step === 3 || step === "all") && !slot) e.proposed_slot = t.newq.errSlot;
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function reset() {
    setName("");
    setPhone("");
    setOneOff(null);
    setServiceIndex(null);
    setUnits(1);
    setOwnPrice("");
    setSlot(null);
    setPercent(o.depositPercent);
    setErrors({});
    setMessage(null);
  }

  /**
   * Save the quote, then open WhatsApp with the message. Without business details yet, opens the
   * one-time business sheet first; `afterSheet` skips that check once the sheet has saved.
   */
  async function send(company = bizName, afterSheet = false): Promise<{ ok: boolean; errors?: FieldErrors }> {
    if (pending) return { ok: false };
    if (needsBusiness && !afterSheet) {
      setBusinessSheet(true);
      return { ok: false };
    }
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const res = await o.actions.createQuote({
        customer_name: name,
        customer_phone: phone,
        service_scope: customerJob,
        proposed_slot: slot ? slotLabel(slot) : "",
        slot_date: slot?.date,
        slot_window: slot?.window,
        customer_language: customerLang,
        // A missing price goes through as typed, so the server's own error shows on the field.
        total: totalCents ? centsToInputString(totalCents) : ownPrice,
        deposit: centsToInputString(depositCents),
      });
      if (!res.ok) {
        if (res.needsBusiness) {
          setNeedsBusiness(true);
          setBusinessSheet(true);
        } else if (res.limitReached) setLimitReached(true);
        else {
          setErrors(serverErrors(t, res.errors ?? {}));
          setMessage(res.message ? serverText(t, res.message) : res.errors ? t.common.fixFields : null);
        }
        return { ok: false, errors: res.errors };
      }
      const q = res.quote;
      const cl = q.customer_language ?? customerLang;
      const url = waLink(
        q.customer_phone,
        quoteMessage(
          {
            customerName: q.customer_name,
            companyName: company,
            job: q.service_scope,
            slot: quoteSlotText(q, cl),
            totalCents: q.total_cents,
            depositCents: q.deposit_cents,
            link: `${o.linkBase}${q.id}`,
          },
          cl,
        ),
      );
      o.onCreated?.(q);
      setSent({ url, name: q.customer_name, depositCents: q.deposit_cents });
      reset();
      const w = window.open(url, "_blank");
      if (w) w.opener = null;
      return { ok: true };
    } catch {
      setMessage(t.common.offline);
      return { ok: false };
    } finally {
      setPending(false);
    }
  }

  /** The one-time business sheet saved: remember the details and send straight away. */
  function businessSaved(saved: BusinessBasics) {
    setBizName(saved.company_name);
    setNeedsBusiness(!hasBusinessBasics(saved));
    setBusinessSheet(false);
    void send(saved.company_name, true);
  }

  return {
    name,
    setName,
    phone,
    setPhone,
    services,
    serviceIndex,
    service,
    pickService,
    pickCustomer,
    addOneOff,
    presets,
    editPreset,
    removePreset,
    restorePreset,
    nameTaken,
    ownPriced,
    ownPrice,
    setOwnPrice,
    units: unitCount,
    setUnits,
    slot,
    setSlot,
    percent,
    setPercent,
    unitCents,
    totalCents,
    depositCents,
    job,
    slotText,
    customerLang,
    setCustomerLang,
    preview,
    check,
    errors,
    setErrors,
    message,
    pending,
    sent,
    setSent,
    limitReached,
    businessSheet,
    setBusinessSheet,
    bizName,
    businessSaved,
    send,
  };
}

export type QuoteDraft = ReturnType<typeof useQuoteDraft>;
