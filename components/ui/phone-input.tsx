"use client";

import { useState } from "react";
import { formatSgPhoneInput, isValidSgPhone, localPart } from "@/lib/phone";

/** 8-digit Singapore number with live "9123 4567" formatting and inline validation. */
export function PhoneInput({
  id,
  name,
  defaultValue = "",
  error,
  placeholder = "9123 4567",
  value: controlled,
  onChange,
}: {
  id: string;
  name: string;
  defaultValue?: string;
  error?: string;
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  const [internal, setInternal] = useState(defaultValue ? formatSgPhoneInput(localPart(defaultValue)) : "");
  const value = controlled ?? internal;
  const [touched, setTouched] = useState(false);
  const digits = value.replace(/\D/g, "");
  const localError =
    touched && digits.length > 0 && !isValidSgPhone(digits) ? "8 digits, starting with 3, 6, 8 or 9." : undefined;
  const shown = error ?? localError;

  return (
    <>
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-slate-500">+65</span>
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          className="input"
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
