/**
 * Product name, domain and contact details. The single place to change them.
 * Pure constants (safe in server and client components, emails and tests).
 */
import { normalizeSgPhone } from "./phone";

export const BRAND_NAME = "SlotLock SG";
/** Short name used mid-sentence ("SlotLock never holds your money"). */
export const BRAND_SHORT = "SlotLock";
export const BRAND_DOMAIN = "slotlocksg.com";
export const BRAND_URL = `https://${BRAND_DOMAIN}`;

/** General support: shown on /support, Terms, emails and the app footer. */
export const SUPPORT_EMAIL = `support@${BRAND_DOMAIN}`;
/** PDPA requests (access, correction, deletion, withdrawal of consent). Shown on /privacy. */
export const PRIVACY_EMAIL = `privacy@${BRAND_DOMAIN}`;

/**
 * Optional WhatsApp support number (Singapore, 8 digits, e.g. 91234567), set with
 * NEXT_PUBLIC_SUPPORT_WHATSAPP. Placeholder until a support number exists: while it is empty,
 * /support says WhatsApp support is coming soon and points to email.
 */
export function supportWhatsAppNumber(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  return raw ? normalizeSgPhone(raw) : null;
}
