"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/provider";
import { formatSgPhoneInput, isValidSgPhone, localPart } from "@/lib/phone";

/**
 * 8-digit Singapore number: a "+65" prefix behind a divider, live "9123 4567" formatting and inline
 * validation. `tone="white"` is for fields sitting on a mist panel.
 */
export function PhoneInput({
  id,
  name,
  defaultValue = "",
  error,
  placeholder = "9123 4567",
  value: controlled,
  onChange,
  size = "md",
  tone = "mist",
}: {
  id: string;
  name: string;
  defaultValue?: string;
  error?: string;
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
  size?: "md" | "lg";
  tone?: "mist" | "white";
}) {
  const [internal, setInternal] = useState(defaultValue ? formatSgPhoneInput(localPart(defaultValue)) : "");
  const value = controlled ?? internal;
  const [touched, setTouched] = useState(false);
  const t = useT();
  const digits = value.replace(/\D/g, "");
  const localError = touched && digits.length > 0 && !isValidSgPhone(digits) ? t.common.phoneShape : undefined;
  const shown = error ?? localError;

  return (
    <>
      <div
        className={`flex items-center overflow-hidden rounded-btn border-2 transition-colors focus-within:border-pine focus-within:bg-surface has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-solid ${
          shown ? "border-red" : "border-transparent"
        } ${tone === "white" ? "bg-surface" : "bg-mist"} ${size === "lg" ? "h-14 text-[18px]" : "h-13 text-body"}`}
      >
        <span className="self-stretch border-r border-line py-3 pr-3 pl-4 text-sub" aria-hidden>
          +65
        </span>
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-ink placeholder:text-sub/70 focus:outline-none"
          placeholder={placeholder}
          value={value}
          maxLength={9}
          onBlur={() => setTouched(true)}
          onChange={(e) => {
            const v = formatSgPhoneInput(e.target.value);
            if (onChange) onChange(v);
            else setInternal(v);
          }}
          aria-invalid={Boolean(shown)}
          aria-describedby={shown ? `${id}-error` : undefined}
        />
      </div>
      {shown && (
        <p id={`${id}-error`} className="field-error">
          {shown}
        </p>
      )}
    </>
  );
}
