"use client";

import { MailCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { useT } from "@/components/i18n/provider";
import { SubmitButton } from "@/components/ui/submit-button";
import { serverText } from "@/lib/i18n";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm({ next, prospect, referral, initial }: { next: string; prospect: string; referral: string; initial?: LoginState }) {
  const [state, action] = useActionState<LoginState, FormData>(sendMagicLink, initial ?? { status: "idle" });
  /** "Use a different email" goes back to the form, keeping the last address to edit. */
  const [dismissed, setDismissed] = useState<LoginState | null>(null);
  const t = useT();
  const l = t.login;

  if (state.status === "sent" && state !== dismissed) {
    return (
      <section className="flex flex-col gap-3 rounded-panel bg-mist px-4 py-[18px]" role="status" aria-labelledby="sent-title">
        <span className="flex size-12 items-center justify-center rounded-full bg-tint text-pine" aria-hidden>
          <MailCheck size={24} />
        </span>
        <h2 id="sent-title" className="text-section font-bold">
          {l.sentTitle}
        </h2>
        <p className="text-base">{l.sentBody(state.email ?? "")}</p>
        <p className="text-secondary text-sub">{l.spam}</p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start text-base font-bold text-pine underline-offset-2 hover:underline"
          onClick={() => setDismissed(state)}
        >
          {l.differentEmail}
        </button>
      </section>
    );
  }

  const error = state.status === "error";
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="p" value={prospect} />
      <input type="hidden" name="ref" value={referral} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="label">
          {l.email}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          placeholder={l.emailPh}
          className="input"
          aria-invalid={error}
          aria-describedby={error ? "email-error" : undefined}
        />
        {error && (
          <p id="email-error" className="field-error">
            {serverText(t, state.message)}
          </p>
        )}
      </div>
      <SubmitButton pendingText={l.sending}>{l.send}</SubmitButton>
      <p className="text-secondary text-sub">{l.noPassword}</p>
    </form>
  );
}
