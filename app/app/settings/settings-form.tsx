"use client";

import { CircleCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { PayNowFields } from "@/components/ui/paynow-fields";
import { PhoneInput } from "@/components/ui/phone-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { clampPercent, parsePresets } from "@/lib/presets";
import type { Profile } from "@/lib/types";
import { saveSettings, type SettingsState } from "./actions";
import { PresetsEditor } from "./presets-editor";

export function SettingsForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveSettings, {});
  const [gst, setGst] = useState(profile.gst_registered);
  const e = state.errors ?? {};

  return (
    <form action={action} className="space-y-4" noValidate>
      <section className="card space-y-4">
        <div>
          <h2 className="font-bold">Your business</h2>
          <p className="text-sm text-slate-500">Only the name and PayNow ID are needed to send quotes. Everything else is optional.</p>
        </div>
        <div>
          <label htmlFor="company_name" className="label">
            Business or trading name
          </label>
          <input id="company_name" name="company_name" className="input" defaultValue={profile.company_name ?? ""} />
          {e.company_name && <p className="field-error">{e.company_name}</p>}
        </div>
        <div>
          <label htmlFor="uen" className="label">
            UEN <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input id="uen" name="uen" className="input uppercase" defaultValue={profile.uen ?? ""} autoCapitalize="characters" />
          {e.uen && <p className="field-error">{e.uen}</p>}
          <p className="mt-1 text-sm text-slate-500">
            {!profile.uen
              ? "Add it to show it on quotes and invoices, and to get the ACRA verified badge."
              : profile.uen_verified
                ? `Verified with ACRA as ${profile.uen_verified_name ?? "registered"}.`
                : "Not verified yet. Customers see “UEN provided by merchant”."}
          </p>
        </div>
        <div>
          <label htmlFor="business_whatsapp" className="label">
            Business WhatsApp <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <PhoneInput id="business_whatsapp" name="business_whatsapp" defaultValue={profile.business_whatsapp ?? ""} error={e.business_whatsapp} />
        </div>
      </section>

      <section className="card">
        <PayNowFields
          defaultType={profile.paynow_proxy_type ?? "mobile"}
          defaultValue={profile.paynow_proxy_value ?? ""}
          errors={e}
        />
      </section>

      <section className="card space-y-4">
        <h2 className="font-bold">Quotes and warranty</h2>
        <PresetsEditor initial={parsePresets(profile.service_presets)} errors={e} />
        <div>
          <label htmlFor="deposit_percent" className="label">
            Default deposit (% of the price)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="deposit_percent"
              name="deposit_percent"
              className="input w-28 tabular-nums"
              inputMode="numeric"
              defaultValue={clampPercent(profile.deposit_percent)}
              aria-describedby="deposit_percent_help"
            />
            <span className="text-slate-500">%</span>
          </div>
          {e.deposit_percent && <p className="field-error">{e.deposit_percent}</p>}
          <p id="deposit_percent_help" className="mt-1 text-sm text-slate-500">
            Filled in on every new quote, rounded to the dollar. You can change it per quote. 0 means no deposit.
          </p>
        </div>
        <div>
          <label htmlFor="default_warranty_days" className="label">
            Warranty (days)
          </label>
          <input
            id="default_warranty_days"
            name="default_warranty_days"
            className="input"
            inputMode="numeric"
            defaultValue={profile.default_warranty_days}
          />
          {e.default_warranty_days && <p className="field-error">{e.default_warranty_days}</p>}
        </div>
        <div>
          <label htmlFor="google_review_url" className="label">
            Google review link
          </label>
          <input
            id="google_review_url"
            name="google_review_url"
            className="input"
            inputMode="url"
            placeholder="https://g.page/r/…/review"
            defaultValue={profile.google_review_url ?? ""}
          />
          {e.google_review_url && <p className="field-error">{e.google_review_url}</p>}
          <p className="mt-1 text-sm text-slate-500">Shown on the warranty card. Leave blank to hide the review button.</p>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">GST</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name="gst_registered"
            className="h-5 w-5 accent-brand-600"
            checked={gst}
            onChange={(ev) => setGst(ev.target.checked)}
          />
          <span>I am GST-registered (invoices become “Tax Invoice”, prices include 9% GST)</span>
        </label>
        {gst && (
          <div>
            <label htmlFor="gst_reg_no" className="label">
              GST registration number
            </label>
            <input id="gst_reg_no" name="gst_reg_no" className="input uppercase" defaultValue={profile.gst_reg_no ?? ""} />
            {e.gst_reg_no && <p className="field-error">{e.gst_reg_no}</p>}
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Emails</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" name="digest_enabled" className="h-5 w-5 accent-brand-600" defaultChecked={profile.digest_enabled} />
          <span>Morning digest at 9am (only on days with quotes or balances to chase)</span>
        </label>
        <p className="text-sm text-slate-500">
          You will always get an instant email when a customer says they have paid. Emails go to {profile.email}.
        </p>
      </section>

      {state.message && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {state.message}
        </p>
      )}
      {state.errors && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          Please fix the highlighted fields.
        </p>
      )}
      {state.saved && (
        <p className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800" role="status">
          <CircleCheck size={18} aria-hidden /> Settings saved.
        </p>
      )}
      {state.uenNote && (
        <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700" role="status">
          {state.uenNote}
        </p>
      )}
      <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
    </form>
  );
}
