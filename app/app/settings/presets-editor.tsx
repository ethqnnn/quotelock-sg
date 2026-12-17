"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/components/i18n/provider";
import { centsToInputString } from "@/lib/money";
import { MAX_PRESETS, type ServicePreset } from "@/lib/presets";
import type { FieldErrors } from "@/lib/validation";

interface Row {
  key: number;
  name: string;
  price: string;
}

/**
 * The service chips on the quote form, each with a default price per unit. Submitted as repeated
 * preset_name / preset_price fields in order; blank rows are ignored by the server.
 */
export function PresetsEditor({ initial, errors }: { initial: ServicePreset[]; errors: FieldErrors }) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((p, i) => ({ key: i, name: p.name, price: p.price_cents > 0 ? centsToInputString(p.price_cents) : "" })),
  );
  const [nextKey, setNextKey] = useState(initial.length);
  const t = useT().settings;

  function update(key: number, patch: Partial<Row>) {
    setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  return (
    <fieldset className="space-y-2">
      <legend className="label">{t.servicesLegend}</legend>
      <p className="text-secondary text-sub">{t.servicesNote}</p>
      {rows.map((row, i) => (
        <div key={row.key}>
          <div className="flex items-center gap-2">
            <input
              name="preset_name"
              className="input min-w-0 flex-1"
              value={row.name}
              onChange={(e) => update(row.key, { name: e.target.value })}
              aria-label={t.serviceName(i + 1)}
              maxLength={40}
              placeholder={t.servicePh}
            />
            <div className="flex w-28 shrink-0 items-center gap-1">
              <span className="text-sub">S$</span>
              <input
                name="preset_price"
                className="input tabular-nums"
                inputMode="decimal"
                value={row.price}
                onChange={(e) => update(row.key, { price: e.target.value })}
                aria-label={t.servicePrice(i + 1)}
                placeholder="—"
              />
            </div>
            <button
              type="button"
              className="btn btn-ghost shrink-0 px-2"
              aria-label={t.serviceRemove(row.name || t.serviceFallback(i + 1))}
              onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}
              disabled={rows.length <= 1}
            >
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
          {errors[`preset_${i}`] && <p className="field-error">{errors[`preset_${i}`]}</p>}
        </div>
      ))}
      {errors.presets && <p className="field-error">{errors.presets}</p>}
      {rows.length < MAX_PRESETS && (
        <button
          type="button"
          className="btn btn-tonal w-full"
          onClick={() => {
            setRows((r) => [...r, { key: nextKey, name: "", price: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          <Plus size={18} aria-hidden /> {t.addService}
        </button>
      )}
    </fieldset>
  );
}
