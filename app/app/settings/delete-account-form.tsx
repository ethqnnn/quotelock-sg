"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { useT } from "@/components/i18n/provider";
import { SubmitButton } from "@/components/ui/submit-button";
import { serverText } from "@/lib/i18n";
import { deleteAccountAction, type DeleteAccountState } from "./actions";

const CONFIRM_WORD = "DELETE";

/** Permanent account deletion, behind a "Delete my account" button and a typed confirmation. */
export function DeleteAccountForm({ hasSubscription }: { hasSubscription: boolean }) {
  const [state, action] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, {});
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const all = useT();
  const t = all.settings;

  if (!open) {
    return (
      <button type="button" className="btn btn-danger w-full" onClick={() => setOpen(true)}>
        <Trash2 size={18} aria-hidden /> {t.deleteAccount}
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3 rounded-panel bg-red-tint p-4" noValidate>
      <p className="text-base font-bold text-red">{t.cannotUndo}</p>
      <ul className="ml-5 list-disc space-y-1 text-secondary text-ink">
        <li>{t.deleteBullet1}</li>
        <li>{t.deleteBullet2}</li>
        {hasSubscription && <li>{t.deleteBullet3}</li>}
        <li>{t.deleteBullet4}</li>
      </ul>
      <div>
        <label htmlFor="confirm-delete" className="label">
          {t.typeToConfirm(CONFIRM_WORD)}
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
          {serverText(all, state.error)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-tonal" onClick={() => setOpen(false)}>
          {t.keepAccount}
        </button>
        {typed.trim().toUpperCase() === CONFIRM_WORD ? (
          <SubmitButton className="btn min-h-12 w-full rounded-btn bg-red text-white hover:bg-[#9E3124]" pendingText={t.deleting}>
            {t.deleteForever}
          </SubmitButton>
        ) : (
          <button type="button" className="btn min-h-12 w-full rounded-btn bg-red text-white opacity-50" disabled>
            {t.deleteForever}
          </button>
        )}
      </div>
    </form>
  );
}
