/**
 * The keyed one-way code stored in the identity ledger (Phase 9, migration 0010): HMAC-SHA256 of
 * "kind:normalised value" with the server secret IDENTITY_HASH_SECRET. Raw values are never stored.
 * Plain Node (no "server-only") so the support and load-test scripts compute the same codes.
 */
import { createHmac } from "node:crypto";

export type IdentityKind = "email" | "phone" | "uen";

export function identityHash(kind: IdentityKind, normalised: string, secret: string): string {
  if (!secret || secret.length < 32) throw new Error("IDENTITY_HASH_SECRET is missing or too short.");
  return createHmac("sha256", secret).update(`${kind}:${normalised}`).digest("hex");
}

const GMAIL = new Set(["gmail.com", "googlemail.com"]);

/**
 * One form per mailbox: lower case, no spaces. For Gmail (and googlemail.com) dots and anything
 * after a "+" are ignored, as Gmail delivers them all to the same inbox.
 */
export function normaliseEmail(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at <= 0) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (GMAIL.has(domain)) {
    local = local.split("+")[0].replace(/\./g, "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}
