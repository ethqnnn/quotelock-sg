"use server";

import { createUserClient } from "@/lib/db/client";
import { rateLimit } from "@/lib/db/rate-limit";
import { publicEnv } from "@/lib/env";

export interface LoginState {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
}

function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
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
  const prospect = String(formData.get("p") ?? "");
  if (/^[0-9a-f-]{36}$/i.test(prospect)) confirmUrl.searchParams.set("p", prospect);

  const supabase = await createUserClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: confirmUrl.toString(), shouldCreateUser: true },
  });
  if (error) {
    console.error("signInWithOtp failed", error.message);
    return { status: "error", message: "We could not send the link. Please try again in a minute.", email };
  }
  return { status: "sent", email };
}
