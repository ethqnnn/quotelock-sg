"use client";

import { CircleCheck } from "lucide-react";
import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { addProspectAction, bulkImportAction, type AddProspectState, type BulkImportState } from "./actions";

const FIELDS = [
  { name: "company", label: "Company *", placeholder: "Apex Aircon Servicing Pte Ltd" },
  { name: "uen", label: "UEN", placeholder: "202234567K" },
  { name: "phone", label: "Phone (WhatsApp)", placeholder: "9123 4567", inputMode: "tel" as const },
  { name: "email", label: "Email", placeholder: "boss@apexaircon.sg", inputMode: "email" as const },
  { name: "reviewUrl", label: "Google review link", placeholder: "https://g.page/r/..." },
  { name: "trade", label: "Trade", placeholder: "aircon" },
];

export function AddProspectForm() {
  const [state, action] = useActionState<AddProspectState, FormData>(addProspectAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.name}>
            <label htmlFor={`p-${f.name}`} className="label">
              {f.label}
            </label>
            <input
              id={`p-${f.name}`}
              name={f.name}
              className="input"
              placeholder={f.placeholder}
              inputMode={f.inputMode}
              autoComplete="off"
              defaultValue={state.values?.[f.name] ?? ""}
              aria-invalid={Boolean(state.errors?.[f.name])}
            />
            {state.errors?.[f.name] && <p className="field-error">{state.errors[f.name]}</p>}
          </div>
        ))}
      </div>
      {state.message && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {state.message}
        </p>
      )}
      {state.added && (
        <p className="flex items-center gap-2 text-sm text-green-800" role="status">
          <CircleCheck size={18} aria-hidden /> Prospect added.
        </p>
      )}
      <SubmitButton pendingText="Adding…">Add prospect</SubmitButton>
    </form>
  );
}

export function BulkImportForm() {
  const [state, action] = useActionState<BulkImportState, FormData>(bulkImportAction, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="bulk-csv" className="label">
        Paste CSV rows: <code className="text-xs">company,uen,phone,email,reviewUrl,trade</code>
      </label>
      <textarea
        id="bulk-csv"
        name="csv"
        rows={6}
        className="input font-mono text-sm"
        defaultValue={state.csv ?? ""}
        placeholder={"company,uen,phone,email,reviewUrl,trade\nApex Aircon Servicing Pte Ltd,202234567K,91234567,boss@apex.sg,https://g.page/r/xyz,aircon"}
      />
      {state.message && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {state.message}
        </p>
      )}
      {state.added !== undefined && (
        <p className="flex items-center gap-2 text-sm text-green-800" role="status">
          <CircleCheck size={18} aria-hidden /> Imported {state.added} prospect(s).
        </p>
      )}
      {state.rowErrors && state.rowErrors.length > 0 && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          <p className="font-semibold">{state.rowErrors.length} row(s) skipped:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {state.rowErrors.slice(0, 20).map((e) => (
              <li key={e.line}>
                Row {e.line}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      <SubmitButton pendingText="Importing…">Import rows</SubmitButton>
    </form>
  );
}
