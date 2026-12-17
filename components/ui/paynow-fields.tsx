"use client";

import { useState } from "react";
import { dict, type Dict } from "@/lib/i18n";
import { formatSgPhoneInput, localPart } from "@/lib/phone";

/** PayNow proxy type toggle (UEN / mobile) plus the value field. */
export function PayNowFields({
  defaultType,
  defaultValue,
  errors,
  t = dict("en").settings,
}: {
  defaultType: "uen" | "mobile";
  defaultValue: string;
  errors?: { paynow_proxy_type?: string; paynow_proxy_value?: string };
  t?: Dict["settings"];
}) {
  const [type, setType] = useState<"uen" | "mobile">(defaultType);
  const [value, setValue] = useState(
    defaultType === "mobile" && defaultValue ? formatSgPhoneInput(localPart(defaultValue)) : defaultValue,
  );

  return (
    <fieldset>
      <legend className="label">{t.paynowLegend}</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup">
        {(["uen", "mobile"] as const).map((kind) => (
          <label
            key={kind}
            className={`chip cursor-pointer justify-center ${
              type === kind ? "border-pine bg-pine text-white" : "border-line bg-surface text-ink"
            }`}
          >
            <input
              type="radio"
              name="paynow_proxy_type"
              value={kind}
              checked={type === kind}
              onChange={() => {
                setType(kind);
                setValue("");
              }}
              className="sr-only"
            />
            {kind === "uen" ? t.paynowUenOption : t.paynowMobileOption}
          </label>
        ))}
      </div>
      {errors?.paynow_proxy_type && <p className="field-error">{errors.paynow_proxy_type}</p>}
      <div className="mt-3">
        <label htmlFor="paynow_proxy_value" className="label">
          {type === "uen" ? t.paynowUenLabel : t.paynowMobileLabel}
        </label>
        <div className="flex items-center gap-2">
          {type === "mobile" && <span className="text-sub">+65</span>}
          <input
            id="paynow_proxy_value"
            name="paynow_proxy_value"
            className="input"
            inputMode={type === "mobile" ? "tel" : "text"}
            autoCapitalize={type === "uen" ? "characters" : "off"}
            placeholder={type === "uen" ? t.paynowUenPh : "9123 4567"}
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
