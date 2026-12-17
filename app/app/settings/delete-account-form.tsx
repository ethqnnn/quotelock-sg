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
    <form action={action} className="flex flex-col gap-3 rounded-panel bg-red-tint p-4" noValidate>
      <p className="text-base font-bold text-red">This cannot be undone.</p>
      <ul className="ml-5 list-disc space-y-1 text-secondary text-ink">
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
        <button type="button" className="btn btn-tonal" onClick={() => setOpen(false)}>
          Keep my account
        </button>
        {typed.trim().toUpperCase() === CONFIRM_WORD ? (
          <SubmitButton className="btn min-h-12 w-full rounded-btn bg-red text-white hover:bg-[#9E3124]" pendingText="Deleting…">
            Delete forever
          </SubmitButton>
        ) : (
          <button type="button" className="btn min-h-12 w-full rounded-btn bg-red text-white opacity-50" disabled>
            Delete forever
          </button>
        )}
      </div>
    </form>
  );
}
