"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { PhoneInput } from "@/components/ui/phone-input";
import type { BusinessBasics } from "@/lib/business";
import type { SaveBusinessResult } from "@/lib/dashboard-types";
import type { PayNowProxyType } from "@/lib/paynow";
import { normalizeSgPhone } from "@/lib/phone";
import type { FieldErrors } from "@/lib/validation";
import { normalizeUen } from "@/lib/validation";

/**
 * The one short sheet shown the first time Send is pressed: the two details a PayNow QR cannot be
 * made without. Built on Sheet (native modal dialog: focus trap, Escape, backdrop).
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
  const [company, setCompany] = useState(initialName);
  const [type, setType] = useState<PayNowProxyType>("mobile");
  const [mobile, setMobile] = useState("");
  const [uen, setUen] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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

  return (
    <Sheet title="One last thing" onClose={onClose} closeOnBackdrop={false}>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <p className="-mt-2 text-base text-sub">Your customer needs these to pay the deposit by PayNow. We only ask once.</p>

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
          <Segmented
            labelledBy="biz-paynow-label"
            value={type}
            onChange={setType}
            options={[
              { value: "mobile", label: "Mobile number" },
              { value: "uen", label: "UEN" },
            ]}
          />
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
          <p className="text-secondary font-medium text-red" role="alert">
            {message}
          </p>
        )}

        <div className="flex flex-col gap-1">
          <Button type="submit" variant="primary" icon={Send} busy={pending} className="w-full">
            {pending ? "Saving…" : "Save and send on WhatsApp"}
          </Button>
          <button type="button" className="btn btn-ghost w-full" onClick={onClose}>
            Not now
          </button>
          <p className="text-center text-small text-sub">You can change these any time in Settings.</p>
        </div>
      </form>
    </Sheet>
  );
}
