"use client";

import { CircleCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { useT } from "@/components/i18n/provider";
import { PayNowFields } from "@/components/ui/paynow-fields";
import { PhoneInput } from "@/components/ui/phone-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { serverErrors, serverText } from "@/lib/i18n";
import { clampPercent, parsePresets } from "@/lib/presets";
import type { Profile } from "@/lib/types";
import { saveSettings, type SettingsState } from "./actions";
import { PresetsEditor } from "./presets-editor";

export function SettingsForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState<SettingsState, FormData>(saveSettings, {});
  const [gst, setGst] = useState(profile.gst_registered);
  const all = useT();
  const t = all.settings;
  const e = serverErrors(all, state.errors ?? {});
  const opt = <span className="font-normal text-sub">{all.common.optional}</span>;

  return (
    <form action={action} className="flex flex-col gap-7" noValidate>
      <section className="flex flex-col gap-5 border-t border-line pt-7 first:border-t-0 first:pt-0">
        <div>
          <h2 className="text-section font-bold">{t.business}</h2>
          <p className="text-secondary text-sub">{t.businessNote}</p>
        </div>
        <div>
          <label htmlFor="company_name" className="label">
            {t.tradingName}
          </label>
          <input id="company_name" name="company_name" className="input" defaultValue={profile.company_name ?? ""} />
          {e.company_name && <p className="field-error">{e.company_name}</p>}
        </div>
        <div>
          <label htmlFor="uen" className="label">
            {t.uen} {opt}
          </label>
          <input id="uen" name="uen" className="input uppercase" defaultValue={profile.uen ?? ""} autoCapitalize="characters" />
          {e.uen && <p className="field-error">{e.uen}</p>}
          <p className="mt-1 text-secondary text-sub">
            {!profile.uen ? t.uenAdd : profile.uen_verified ? t.uenVerified(profile.uen_verified_name ?? t.uenRegistered) : t.uenNotVerified}
          </p>
        </div>
        <div>
          <label htmlFor="business_whatsapp" className="label">
            {t.businessWa} {opt}
          </label>
          <PhoneInput id="business_whatsapp" name="business_whatsapp" defaultValue={profile.business_whatsapp ?? ""} error={e.business_whatsapp} />
        </div>
      </section>

      <section className="border-t border-line pt-7">
        <PayNowFields
          defaultType={profile.paynow_proxy_type ?? "mobile"}
          defaultValue={profile.paynow_proxy_value ?? ""}
          errors={e}
          t={t}
        />
      </section>

      <section className="flex flex-col gap-5 border-t border-line pt-7 first:border-t-0 first:pt-0">
        <h2 className="text-section font-bold">{t.quotesWarranty}</h2>
        <PresetsEditor initial={parsePresets(profile.service_presets)} errors={e} />
        <div>
          <label htmlFor="deposit_percent" className="label">
            {t.depositDefault}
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
            <span className="text-sub">%</span>
          </div>
          {e.deposit_percent && <p className="field-error">{e.deposit_percent}</p>}
          <p id="deposit_percent_help" className="mt-1 text-secondary text-sub">
            {t.depositHelp}
          </p>
        </div>
        <div>
          <label htmlFor="default_warranty_days" className="label">
            {t.warrantyDays}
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
            {t.reviewLink}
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
          <p className="mt-1 text-secondary text-sub">{t.reviewHelp}</p>
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-line pt-7">
        <h2 className="text-section font-bold">{t.gst}</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name="gst_registered"
            className="size-6 shrink-0 accent-pine"
            checked={gst}
            onChange={(ev) => setGst(ev.target.checked)}
          />
          <span>{t.gstLabel}</span>
        </label>
        {gst && (
          <div>
            <label htmlFor="gst_reg_no" className="label">
              {t.gstNo}
            </label>
            <input id="gst_reg_no" name="gst_reg_no" className="input uppercase" defaultValue={profile.gst_reg_no ?? ""} />
            {e.gst_reg_no && <p className="field-error">{e.gst_reg_no}</p>}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4 border-t border-line pt-7">
        <h2 className="text-section font-bold">{t.emails}</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" name="digest_enabled" className="size-6 shrink-0 accent-pine" defaultChecked={profile.digest_enabled} />
          <span>{t.digest}</span>
        </label>
        <p className="text-secondary text-sub">{t.emailNote(profile.email ?? "")}</p>
      </section>

      {state.message && (
        <p className="text-secondary font-medium text-red" role="alert">
          {serverText(all, state.message)}
        </p>
      )}
      {state.errors && (
        <p className="text-secondary font-medium text-red" role="alert">
          {all.common.fixFields}
        </p>
      )}
      {state.saved && (
        <p className="flex items-center gap-2 text-secondary font-bold text-pine" role="status">
          <CircleCheck size={18} aria-hidden /> {t.saved}
        </p>
      )}
      {state.uenNote && (
        <p className="text-secondary text-sub" role="status">
          {serverText(all, state.uenNote)}
        </p>
      )}
      <SubmitButton pendingText={all.common.saving}>{t.saveSettings}</SubmitButton>
    </form>
  );
}
