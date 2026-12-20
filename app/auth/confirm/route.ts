import type { EmailOtpType } from "@supabase/supabase-js";
import { after, NextResponse, type NextRequest } from "next/server";
import { sendWelcomeIfNew } from "@/lib/db/account-emails";
import { createUserClient } from "@/lib/db/client";
import { registerAtSignIn } from "@/lib/db/identity";
import { langFromPreferences } from "@/lib/i18n/langs";
import { nextFromEmailLink } from "@/lib/safe-next";

/** A brand-new account starts in the browser's language (DESIGN-SPEC section 6). Never blocks sign-in. */
async function setFirstLanguage(supabase: Awaited<ReturnType<typeof createUserClient>>, acceptLanguage: string | null) {
  const lang = langFromPreferences(acceptLanguage);
  if (lang === "en") return;
  try {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data: profile } = await supabase.from("profiles").select("ui_language, created_at").eq("id", auth.user.id).maybeSingle();
    const fresh = profile && Date.now() - new Date(profile.created_at).getTime() < 15 * 60 * 1000;
    if (fresh && profile.ui_language === "en") await supabase.from("profiles").update({ ui_language: lang }).eq("id", auth.user.id);
  } catch {
    // The language can always be changed in the app.
  }
}

/**
 * Magic-link landing. Supports both the token_hash link (recommended: works even if the email is
 * opened in a different browser, see README) and the PKCE ?code= link.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  // The email link carries "next" from the sign-in form; only paths on this site are followed.
  const next = nextFromEmailLink(searchParams);

  const supabase = await createUserClient();
  let ok = false;

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  if (!ok) return NextResponse.redirect(new URL("/login?error=link", origin));
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  // Identity ledger (Phase 9): register the email (and any PayNow, WhatsApp, verified UEN) now, so a
  // real user is never stuck at Send. A brand-new account that is a Gmail variant of an existing one
  // is removed and shown its own page; the sign-in screen never shows that message.
  if (userId && (await registerAtSignIn(userId)) === "duplicate_signup") {
    await supabase.auth.signOut().catch(() => {});
    return NextResponse.redirect(new URL("/account-exists", origin));
  }
  await setFirstLanguage(supabase, request.headers.get("accept-language"));
  // Welcome email for a brand-new account, after the redirect is sent (never delays sign-in).
  if (userId) after(() => sendWelcomeIfNew(userId));
  return NextResponse.redirect(new URL(next, origin));
}
