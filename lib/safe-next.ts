/** Where to go after sign-in: only a path on this site ("/app…"), never "//other.site" or a full URL. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/app";
}

/**
 * "next" from a sign-in email link. The Supabase templates send
 * /auth/confirm?token_hash=…&type=email&redirect_to={{ .RedirectTo }}, where RedirectTo is the
 * emailRedirectTo the sign-in form set (…/auth/confirm?next=/app/…). Only the "next" path inside it
 * is used, through safeNext: the link never redirects to redirect_to itself, so another site in it
 * goes nowhere. A plain ?next= (older template) is checked the same way.
 */
export function nextFromEmailLink(params: URLSearchParams): string {
  const direct = params.get("next");
  if (direct !== null) return safeNext(direct);
  const redirectTo = params.get("redirect_to");
  if (!redirectTo) return "/app";
  try {
    return safeNext(new URL(redirectTo, "https://placeholder.invalid").searchParams.get("next"));
  } catch {
    return "/app";
  }
}
