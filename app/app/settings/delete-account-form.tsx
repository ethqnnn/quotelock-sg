"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteAccountAction, type DeleteAccountState } from "./actions";

const CONFIRM_WORD = "DELETE";

/** Permanent account deletion, behind a "Delete my account" button and a typed confirmation. */
export function DeleteAccountForm({ hasSubscription }: { hasSubscription: boolean }) {
  const [state, action] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, {});
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  if (!open) {
    return (
      <button type="button" className="btn btn-danger w-full" onClick={() => setOpen(true)}>
        <Trash2 size={18} aria-hidden /> Delete my account
      </button>
    );
  }

  return (
    <form action={action} className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3" noValidate>
      <p className="text-sm font-semibold text-red-900">This cannot be undone.</p>
      <ul className="ml-5 list-disc space-y-1 text-sm text-red-900">
        <li>Your account, company details and every job are deleted straight away.</li>
        <li>Quote, invoice and warranty links you sent to customers stop working.</li>
        {hasSubscription && <li>Your subscription is cancelled now. Fees already paid are not refunded.</li>}
        <li>Export your data first if you want to keep a copy.</li>
      </ul>
      <div>
        <label htmlFor="confirm-delete" className="label">
          Type {CONFIRM_WORD} to confirm
        </label>
        <input
          id="confirm-delete"
          name="confirm"
          className="input uppercase"
          autoComplete="off"
          autoCapitalize="characters"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
      {state.error && (
        <p className="field-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
          Keep my account
        </button>
        {typed.trim().toUpperCase() === CONFIRM_WORD ? (
          <SubmitButton className="btn w-full bg-red-600 text-white hover:bg-red-700" pendingText="Deleting…">
            Delete forever
          </SubmitButton>
        ) : (
          <button type="button" className="btn w-full bg-red-600 text-white opacity-50" disabled>
            Delete forever
          </button>
        )}
      </div>
    </form>
  );
}
