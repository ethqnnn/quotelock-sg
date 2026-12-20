/** Outcome of one email send. Pure (no I/O) so it can be unit tested. */

/**
 * - `sent`: Resend accepted the email (or replayed the original response for the same key and payload).
 * - `duplicate`: Resend refused because this idempotency key was already used in the last 24h
 *   (409 `invalid_idempotent_request`), or is in flight (409 `concurrent_idempotent_requests`).
 *   The email was, or is being, sent once already: not a failure.
 * - `failed`: anything else. Logged.
 */
export type SendResult = "sent" | "duplicate" | "failed";

const DUPLICATE_ERRORS = new Set(["invalid_idempotent_request", "concurrent_idempotent_requests"]);

/** Reads Resend's error name from a non-2xx response body ({ name, message, statusCode }). */
export function classifyResendResponse(status: number, body: string): SendResult {
  if (status >= 200 && status < 300) return "sent";
  if (status === 409) {
    try {
      const name = (JSON.parse(body) as { name?: unknown }).name;
      if (typeof name === "string" && DUPLICATE_ERRORS.has(name)) return "duplicate";
    } catch {
      // Not JSON: fall through to failed.
    }
  }
  return "failed";
}

/** Resend answered "too many requests" (429): wait and try again this many more times at most. */
export const RATE_LIMIT_RETRIES = 2;
const MAX_WAIT_MS = 5000;

/** How long to wait before retry number `attempt` (0-based): Resend's Retry-After, else 1s, 2s; never over 5s. */
export function retryDelayMs(retryAfter: string | null, attempt: number): number {
  const seconds = retryAfter === null ? NaN : Number(retryAfter);
  const ms = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000 * (attempt + 1);
  return Math.min(ms, MAX_WAIT_MS);
}

export interface RawResponse {
  status: number;
  retryAfter: string | null;
  text: () => Promise<string>;
}

/**
 * Sends, and on a 429 waits and sends again (up to RATE_LIMIT_RETRIES times). Safe: every send
 * carries the same idempotency key, so a retry can never deliver a second copy.
 */
export async function withRateLimitRetry(
  post: () => Promise<RawResponse>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<RawResponse> {
  let res = await post();
  for (let attempt = 0; res.status === 429 && attempt < RATE_LIMIT_RETRIES; attempt++) {
    await sleep(retryDelayMs(res.retryAfter, attempt));
    res = await post();
  }
  return res;
}
