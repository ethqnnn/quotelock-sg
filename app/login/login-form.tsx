"use client";

import { MailCheck } from "lucide-react";
import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm({ next, prospect, referral }: { next: string; prospect: string; referral: string }) {
  const [state, action] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="card text-center" role="status">
        <MailCheck className="mx-auto mb-2 text-pay-600" size={36} aria-hidden />
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="mt-1 text-slate-600">
          We sent a sign-in link to <strong>{state.email}</strong>. Open it on this phone to continue. The link expires in 1
          hour.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="card space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="p" value={prospect} />
      <input type="hidden" name="ref" value={referral} />
      <div>
        <label htmlFor="email" className="label">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          placeholder="you@company.sg"
          className="input"
          aria-invalid={state.status === "error"}
          aria-describedby={state.status === "error" ? "email-error" : undefined}
        />
        {state.status === "error" && (
          <p id="email-error" className="field-error">
            {state.message}
          </p>
        )}
      </div>
      <SubmitButton pendingText="Sending link…">Email me a sign-in link</SubmitButton>
      <p className="text-center text-sm text-slate-500">No password needed. New here? The same link creates your account.</p>
    </form>
  );
}
