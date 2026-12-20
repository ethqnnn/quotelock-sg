/**
 * Phase 9: what counts as "the same business", and the messages people see. Pure (no secrets, no
 * database), so the rules can be unit tested.
 *
 * Two accounts are the same business if they share any one of:
 *   - the sign-up email, normalised (Gmail dots and +tags ignored);
 *   - a phone number: the PayNow mobile or the business WhatsApp number (one kind, so they match
 *     each other), stored as 65XXXXXXXX;
 *   - the business UEN, but only once it has passed the ACRA lookup. A PayNow UEN counts only when it
 *     is that same verified business UEN (filling in a PayNow UEN fills in an empty business UEN, and
 *     the lookup then runs on it). An unverified UEN is never in the ledger, so it cannot block anyone.
 */
import { normaliseEmail, type IdentityKind } from "./identity-hash";
import { normalizeSgPhone } from "./phone";
import type { Profile } from "./types";

export interface Identifier {
  kind: IdentityKind;
  value: string;
}

export type IdentityProfile = Pick<Profile, "email" | "uen" | "uen_verified" | "paynow_proxy_type" | "paynow_proxy_value" | "business_whatsapp">;

/** The account's phone numbers (PayNow mobile and WhatsApp), each once. */
export function phonesOf(p: Pick<Profile, "paynow_proxy_type" | "paynow_proxy_value" | "business_whatsapp">): string[] {
  const out = new Set<string>();
  if (p.paynow_proxy_type === "mobile" && p.paynow_proxy_value) {
    const n = normalizeSgPhone(p.paynow_proxy_value);
    if (n) out.add(n);
  }
  if (p.business_whatsapp) {
    const n = normalizeSgPhone(p.business_whatsapp);
    if (n) out.add(n);
  }
  return [...out];
}

/** The business UEN, when it has passed the ACRA lookup; otherwise none. */
export function heldUen(p: Pick<Profile, "uen" | "uen_verified">): string | null {
  return p.uen && p.uen_verified ? p.uen.replace(/\s+/g, "").toUpperCase() : null;
}

/** Every identifier the account holds in the ledger. */
export function identifiersOf(p: IdentityProfile): Identifier[] {
  const out: Identifier[] = [];
  if (p.email) out.push({ kind: "email", value: normaliseEmail(p.email) });
  for (const phone of phonesOf(p)) out.push({ kind: "phone", value: phone });
  const uen = heldUen(p);
  if (uen) out.push({ kind: "uen", value: uen });
  return out;
}

/** The PayNow, UEN and WhatsApp columns: only the server writes them (migration 0010). */
export const IDENTITY_COLUMNS = ["uen", "paynow_proxy_type", "paynow_proxy_value", "business_whatsapp"] as const;

/**
 * Well-known throwaway inbox services. Blocked at sign-up only: an existing account on one of these
 * domains still gets its sign-in link.
 */
export const DISPOSABLE_DOMAINS: ReadonlySet<string> = new Set([
  "10minutemail.com", "10minutemail.net", "20minutemail.com", "33mail.com", "anonaddy.me", "burnermail.io",
  "byom.de", "discard.email", "discardmail.com", "dispostable.com", "dropmail.me", "emailondeck.com",
  "fakeinbox.com", "fakemail.net", "getairmail.com", "getnada.com", "guerrillamail.biz", "guerrillamail.com",
  "guerrillamail.de", "guerrillamail.info", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com",
  "harakirimail.com", "inboxkitten.com", "jetable.org", "mail.tm", "mail-temp.com", "mailcatch.com",
  "maildrop.cc", "mailinator.com", "mailinator.net", "mailnesia.com", "mailpoof.com", "mintemail.com",
  "moakt.com", "mohmal.com", "mytemp.email", "nada.email", "sharklasers.com", "spam4.me", "spamgourmet.com",
  "temp-mail.io", "temp-mail.org", "tempail.com", "tempmail.com", "tempmail.dev", "tempmail.net",
  "tempmailo.com", "tempr.email", "throwawaymail.com", "trashmail.com", "trashmail.de", "trashmail.net",
  "yopmail.com", "yopmail.fr", "yopmail.net",
]);

export function isDisposableEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return DISPOSABLE_DOMAINS.has(domain);
}

/** Saving a phone number or UEN another active account holds. Never says which account. */
export const IDENTITY_TAKEN =
  "This number or UEN is already used by another SlotLock account. Sign in with that account's email, or email support@slotlocksg.com and we'll sort it out.";
/** A verified UEN that another account already holds (Settings note; the UEN is saved, unverified). */
export const UEN_TAKEN_NOTE =
  "This UEN is already used by another SlotLock account, so it is shown as unverified. If it is yours, email support@slotlocksg.com.";
/** Sign-up with a throwaway email domain. */
export const DISPOSABLE_EMAIL = "Please use an email address you'll keep. Temporary email addresses can't be used.";
/** Sending from an account whose email is held by another account (accounts from before Phase 9). */
export const EMAIL_TAKEN =
  "This email is linked to another SlotLock account. Please sign in with the address you used first, or email support@slotlocksg.com.";
/** The ledger could not be reached (or IDENTITY_HASH_SECRET is missing). */
export const IDENTITY_NOT_READY = "We could not check your account just now. Please try again in a minute.";
