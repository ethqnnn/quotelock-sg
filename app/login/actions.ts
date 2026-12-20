"use server";

import { createUserClient } from "@/lib/db/client";
import { rateLimit } from "@/lib/db/rate-limit";
import { publicEnv } from "@/lib/env";
import { isUuid } from "@/lib/prospects";
import { isReferralCode } from "@/lib/referral";
import { safeNext } from "@/lib/safe-next";
import { DISPOSABLE_EMAIL, isDisposableEmail } from "@/lib/identity-rules";

export interface LoginState {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
}

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Enter a valid email address.", email };
  }
  if (!(await rateLimit("login", 5, 600))) {
    return { status: "error", message: "Too many attempts. Please wait 10 minutes and try again.", email };
  }

  const next = safeNext(formData.get("next"));
  const confirmUrl = new URL(`${publicEnv.siteUrl()}/auth/confirm`);
  confirmUrl.searchParams.set("next", next);

  // Signup attribution (demo prospect, referral). Supabase stores this metadata only when the
  // account is created, and the signup trigger validates it, so existing users are unaffected and
  // it works even if the email link is opened in another browser.
  const attribution: Record<string, string> = {};
  const prospect = String(formData.get("p") ?? "").trim().toLowerCase();
  if (isUuid(prospect)) attribution.prospect_id = prospect;
  const ref = String(formData.get("ref") ?? "").trim().toLowerCase();
  if (isReferralCode(ref)) attribution.ref = ref;

  // Throwaway inboxes (Phase 9): no new accounts. An existing account on such a domain still gets its
  // link, so the check is Supabase's own "no sign-ups" for these addresses, not a block on sign-in.
  const disposable = isDisposableEmail(email);
  const supabase = await createUserClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: confirmUrl.toString(), shouldCreateUser: !disposable, data: attribution },
  });
  if (error && disposable && /signups? not allowed|not allowed for otp|user not found/i.test(error.message)) {
    return { status: "error", message: DISPOSABLE_EMAIL, email };
  }
  if (error) {
    console.error("signInWithOtp failed", error.message);
    return { status: "error", message: "We could not send the link. Please try again in a minute.", email };
  }
  return { status: "sent", email };
}
