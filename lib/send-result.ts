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
