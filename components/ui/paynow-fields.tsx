"use client";

import { useState } from "react";
import { formatSgPhoneInput, localPart } from "@/lib/phone";

/** PayNow proxy type toggle (UEN / mobile) plus the value field. */
export function PayNowFields({
  defaultType,
  defaultValue,
  errors,
}: {
  defaultType: "uen" | "mobile";
  defaultValue: string;
  errors?: { paynow_proxy_type?: string; paynow_proxy_value?: string };
}) {
  const [type, setType] = useState<"uen" | "mobile">(defaultType);
  const [value, setValue] = useState(
    defaultType === "mobile" && defaultValue ? formatSgPhoneInput(localPart(defaultValue)) : defaultValue,
  );

  return (
    <fieldset>
      <legend className="label">PayNow ID (where deposits are paid)</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup">
        {(["uen", "mobile"] as const).map((t) => (
          <label
            key={t}
            className={`chip cursor-pointer justify-center ${
              type === t ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            <input
              type="radio"
              name="paynow_proxy_type"
              value={t}
              checked={type === t}
              onChange={() => {
                setType(t);
                setValue("");
              }}
              className="sr-only"
            />
            {t === "uen" ? "Company UEN" : "Mobile number"}
          </label>
        ))}
      </div>
      {errors?.paynow_proxy_type && <p className="field-error">{errors.paynow_proxy_type}</p>}
      <div className="mt-3">
        <label htmlFor="paynow_proxy_value" className="label">
          {type === "uen" ? "UEN registered with PayNow" : "Mobile registered with PayNow"}
        </label>
        <div className="flex items-center gap-2">
          {type === "mobile" && <span className="text-slate-500">+65</span>}
          <input
            id="paynow_proxy_value"
            name="paynow_proxy_value"
            className="input"
            inputMode={type === "mobile" ? "tel" : "text"}
            autoCapitalize={type === "uen" ? "characters" : "off"}
            placeholder={type === "uen" ? "Leave blank to use the UEN above" : "9123 4567"}
            value={value}
            onChange={(e) => setValue(type === "mobile" ? formatSgPhoneInput(e.target.value) : e.target.value.toUpperCase())}
            aria-invalid={Boolean(errors?.paynow_proxy_value)}
          />
        </div>
        {errors?.paynow_proxy_value && <p className="field-error">{errors.paynow_proxy_value}</p>}
      </div>
    </fieldset>
  );
}
