/**
 * Referral links. Every contractor gets a 10-character code at signup (see handle_new_user in the
 * migrations). A referred contractor who starts paying earns their referrer one free month.
 */

import { isUuid } from "./prospects";

export function isReferralCode(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{10}$/.test(v);
}

export function referralLink(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/?ref=${code}`;
}

export function referralShareMessage(link: string): string {
  return `I use QuoteLock SG to send quotes on WhatsApp and collect PayNow deposits to lock the slot. Fewer customers ghost after a quote. First 10 jobs free: ${link}`;
}

/** Signup href that keeps the referral code (and demo prospect id) from the current URL's query. */
export function signupHref(search: string): string {
  const sp = new URLSearchParams(search);
  const out = new URLSearchParams();
  const ref = (sp.get("ref") ?? "").toLowerCase();
  if (isReferralCode(ref)) out.set("ref", ref);
  const p = (sp.get("p") ?? "").toLowerCase();
  if (isUuid(p)) out.set("p", p);
  const q = out.toString();
  return q ? `/login?${q}` : "/login";
}
