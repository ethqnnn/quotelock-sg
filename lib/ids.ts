// No look-alike characters (0/O, 1/l/I) so ids survive being read aloud or retyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Unguessable, non-sequential public id: 16 chars from a 57-char alphabet (about 93 bits).
 * Uses the Web Crypto API (Node 18+, Edge runtime and browsers).
 */
export function generatePublicId(length = 16): string {
  const out: string[] = [];
  const limit = 256 - (256 % ALPHABET.length); // rejection sampling avoids modulo bias
  while (out.length < length) {
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit) out.push(ALPHABET[b % ALPHABET.length]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

export function isValidPublicId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_-]{12,64}$/.test(id);
}
