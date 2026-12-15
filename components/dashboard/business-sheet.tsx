"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PhoneInput } from "@/components/ui/phone-input";
import type { BusinessBasics } from "@/lib/business";
import type { SaveBusinessResult } from "@/lib/dashboard-types";
import type { PayNowProxyType } from "@/lib/paynow";
import { normalizeSgPhone } from "@/lib/phone";
import type { FieldErrors } from "@/lib/validation";
import { normalizeUen } from "@/lib/validation";

/**
 * The one short sheet shown the first time Send is pressed: the two details a PayNow QR cannot be
 * made without. A native <dialog> (modal) gives focus trapping, Escape to close and a backdrop.
 */
export function BusinessSheet({
  save,
  initialName,
  onSaved,
  onClose,
}: {
  save: (input: BusinessBasics) => Promise<SaveBusinessResult>;
  initialName: string;
  onSaved: (saved: BusinessBasics) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [company, setCompany] = useState(initialName);
  const [type, setType] = useState<PayNowProxyType>("mobile");
  const [mobile, setMobile] = useState("");
  const [uen, setUen] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const value = type === "mobile" ? (normalizeSgPhone(mobile) ?? mobile) : (normalizeUen(uen) ?? uen);
    const input: BusinessBasics = { company_name: company, paynow_proxy_type: type, paynow_proxy_value: value };
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const res = await save(input);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? null);
        return;
      }
      onSaved({ ...input, company_name: company.trim().replace(/\s+/g, " ") });
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const segment = (t: PayNowProxyType, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={type === t}
      onClick={() => setType(t)}
      className={`min-h-12 flex-1 rounded-md text-body font-semibold transition-colors ${type === t ? "bg-surface text-ink shadow-card" : "text-ink-soft"}`}
    >
      {label}
    </button>
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="biz-title"
      onClose={onClose}
      className="m-0 mt-auto w-full max-w-none rounded-t-card bg-paper p-0 text-ink shadow-raised backdrop:bg-ink/50 sm:m-auto sm:max-w-md sm:rounded-card"
    >
      <form onSubmit={submit} className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" noValidate>
        <div>
          <h2 id="biz-title" className="font-display text-title font-extrabold">
            One last thing
          </h2>
          <p className="mt-1 text-ink-soft">Your customer needs these to pay the deposit by PayNow. We only ask once.</p>
        </div>

        <div>
          <label htmlFor="biz-name" className="label">
            Business or trading name
          </label>
          <input
            id="biz-name"
            className="input"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g. Apex Aircon Servicing"
            autoComplete="organization"
            autoFocus
            aria-invalid={Boolean(errors.company_name)}
          />
          {errors.company_name && <p className="field-error">{errors.company_name}</p>}
        </div>

        <div>
          <p className="label" id="biz-paynow-label">
            Customers pay you by PayNow to your
          </p>
          <div className="flex gap-1 rounded-md bg-line/60 p-1" role="radiogroup" aria-labelledby="biz-paynow-label">
            {segment("mobile", "Mobile number")}
            {segment("uen", "UEN")}
          </div>
          {errors.paynow_proxy_type && <p className="field-error">{errors.paynow_proxy_type}</p>}
        </div>

        {type === "mobile" ? (
          <div>
            <label htmlFor="biz-mobile" className="label">
              PayNow mobile number
            </label>
            <PhoneInput id="biz-mobile" name="paynow_mobile" value={mobile} onChange={setMobile} error={errors.paynow_proxy_value} />
          </div>
        ) : (
          <div>
            <label htmlFor="biz-uen" className="label">
              PayNow UEN
            </label>
            <input
              id="biz-uen"
              className="input uppercase"
              value={uen}
              onChange={(e) => setUen(e.target.value)}
              placeholder="e.g. 202234567K"
              autoCapitalize="characters"
              aria-invalid={Boolean(errors.paynow_proxy_value)}
            />
            {errors.paynow_proxy_value && <p className="field-error">{errors.paynow_proxy_value}</p>}
          </div>
        )}

        {message && (
          <p className="rounded-md bg-overdue-soft p-3 text-overdue" role="alert">
            {message}
          </p>
        )}

        <div className="space-y-2">
          <button type="submit" className="btn btn-wa min-h-12 w-full text-base" disabled={pending} aria-busy={pending}>
            {pending ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : <Send size={20} aria-hidden />}
            {pending ? "Saving…" : "Save and send on WhatsApp"}
          </button>
          <button type="button" className="btn btn-ghost min-h-12 w-full" onClick={() => ref.current?.close()}>
            Not now
          </button>
          <p className="text-center text-caption text-ink-soft">You can change these any time in Settings.</p>
        </div>
      </form>
    </dialog>
  );
}
