"use client";

import { useActionState } from "react";
import { PayNowFields } from "@/components/ui/paynow-fields";
import { PhoneInput } from "@/components/ui/phone-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { completeOnboarding, type OnboardingState } from "./actions";

export function OnboardingForm({ initial }: { initial: Record<string, string> }) {
  const [state, action] = useActionState<OnboardingState, FormData>(completeOnboarding, {});
  const v = state.values ?? initial;
  const e = state.errors ?? {};

  return (
    <form action={action} className="card space-y-5" noValidate>
      <div>
        <label htmlFor="company_name" className="label">
          Company name
        </label>
        <input
          id="company_name"
          name="company_name"
          className="input"
          defaultValue={v.company_name}
          placeholder="Apex Aircon Servicing Pte Ltd"
          autoComplete="organization"
          aria-invalid={Boolean(e.company_name)}
        />
        {e.company_name && <p className="field-error">{e.company_name}</p>}
      </div>
      <div>
        <label htmlFor="uen" className="label">
          UEN
        </label>
        <input
          id="uen"
          name="uen"
          className="input uppercase"
          defaultValue={v.uen}
          placeholder="202234567K"
          autoCapitalize="characters"
          aria-invalid={Boolean(e.uen)}
        />
        {e.uen && <p className="field-error">{e.uen}</p>}
      </div>
      <div>
        <label htmlFor="business_whatsapp" className="label">
          Business WhatsApp number
        </label>
        <PhoneInput id="business_whatsapp" name="business_whatsapp" defaultValue={v.business_whatsapp} error={e.business_whatsapp} />
      </div>
      <PayNowFields
        defaultType={v.paynow_proxy_type === "mobile" ? "mobile" : "uen"}
        defaultValue={v.paynow_proxy_value ?? ""}
        errors={e}
      />
      {state.message && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {state.message}
        </p>
      )}
      <SubmitButton pendingText="Saving…">Start sending quotes</SubmitButton>
      <p className="text-center text-sm text-slate-500">Google review link and warranty days can be set later in Settings.</p>
    </form>
  );
}
