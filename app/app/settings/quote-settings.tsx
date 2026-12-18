"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/provider";
import { RadioMark } from "@/components/ui/radio";
import { Segmented } from "@/components/ui/segmented";
import { clampPercent } from "@/lib/presets";
import type { FieldErrors } from "@/lib/validation";

const DEPOSITS = [0, 20, 30, 50];
const WARRANTIES = [0, 30, 90, 180];
type WarrantyChoice = number | "custom";

/**
 * Quote settings (DESIGN-SPEC section 5): deposit (None / 20 / 30 / 50%), warranty card (Off / 30 /
 * 90 / 180 days / Custom) and how you get paid. Submitted with the settings form as deposit_percent,
 * warranty_choice and default_warranty_days.
 */
export function QuoteSettings({ deposit, warrantyDays, errors }: { deposit: number; warrantyDays: number; errors: FieldErrors }) {
  const all = useT();
  const t = all.settings;
  // A percent saved before these choices (e.g. 25) stays available as its own option.
  const depositOptions = DEPOSITS.includes(clampPercent(deposit)) ? DEPOSITS : [...DEPOSITS, clampPercent(deposit)].sort((a, b) => a - b);
  const [percent, setPercent] = useState(clampPercent(deposit));
  const [choice, setChoice] = useState<WarrantyChoice>(WARRANTIES.includes(warrantyDays) ? warrantyDays : "custom");
  const [custom, setCustom] = useState(WARRANTIES.includes(warrantyDays) ? "" : String(warrantyDays));

  return (
    <>
      <div>
        <p className="label" id="set-deposit">
          {t.depositLabel}
        </p>
        <input type="hidden" name="deposit_percent" value={percent} />
        <Segmented
          labelledBy="set-deposit"
          value={percent}
          onChange={setPercent}
          options={depositOptions.map((p) => ({ value: p, label: p === 0 ? all.common.none : `${p}%` }))}
        />
        {errors.deposit_percent && <p className="field-error">{errors.deposit_percent}</p>}
        <p className="mt-2 text-secondary text-sub">{t.depositNote}</p>
      </div>

      <div>
        <p className="label" id="set-warranty">
          {t.warrantyCard}
        </p>
        <input type="hidden" name="warranty_choice" value={String(choice)} />
        {choice !== "custom" && <input type="hidden" name="default_warranty_days" value={choice} />}
        <Segmented<WarrantyChoice>
          labelledBy="set-warranty"
          // Two rows of three: "Custom" and longer translations fit on a 360px phone.
          columns={3}
          value={choice}
          onChange={setChoice}
          options={[
            ...WARRANTIES.map((d) => ({ value: d as WarrantyChoice, label: d === 0 ? t.warrantyOff : String(d) })),
            { value: "custom" as const, label: t.warrantyCustom },
          ]}
        />
        {choice === "custom" && (
          <div className="mt-3">
            <label htmlFor="default_warranty_days" className="label">
              {t.warrantyDaysLabel}
            </label>
            <input
              id="default_warranty_days"
              name="default_warranty_days"
              className="input w-32 tabular-nums"
              inputMode="numeric"
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="365"
              aria-invalid={Boolean(errors.default_warranty_days)}
            />
          </div>
        )}
        {errors.default_warranty_days && <p className="field-error">{errors.default_warranty_days}</p>}
        <p className="mt-2 text-secondary text-sub">{choice === 0 ? t.warrantyOffNote : t.warrantyNote}</p>
      </div>

      <div>
        <p className="label">{t.payTitle}</p>
        <div className="flex flex-col rounded-btn ring-1 ring-line ring-inset">
          <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
            <RadioMark checked />
            <div className="min-w-0">
              <p className="text-body font-bold">{t.payPaynow}</p>
              <p className="text-secondary text-sub">{t.payPaynowNote}</p>
            </div>
          </div>
          {/* Needs Stripe Connect per contractor: shown, not offered (DESIGN-SPEC section 7, item 7). */}
          <div className="px-4 py-3.5 pl-[52px]">
            <p className="text-body font-medium text-sub">{t.payAuto}</p>
            <p className="text-secondary text-sub">{t.payAutoNote}</p>
          </div>
        </div>
      </div>
    </>
  );
}
