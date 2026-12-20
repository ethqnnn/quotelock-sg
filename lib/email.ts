import "server-only";

import { serverEnv } from "./server-env";
import { classifyResendResponse, withRateLimitRetry, type SendResult } from "./send-result";

export type { SendResult };

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend idempotency key: the same key within 24h sends only once (safe cron retries). */
  idempotencyKey?: string;
}

/** Sends through the Resend REST API. Never throws: failures are logged and returned as `failed`. */
export async function sendEmail(msg: EmailMessage): Promise<SendResult> {
  let apiKey: string;
  try {
    apiKey = serverEnv.resendApiKey();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return "failed";
  }
  try {
    const body = JSON.stringify({ from: serverEnv.emailFrom(), to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text });
    // Too many at once (429): wait and retry with the same idempotency key, so never two copies.
    const res = await withRateLimitRetry(async () => {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(msg.idempotencyKey ? { "Idempotency-Key": msg.idempotencyKey } : {}),
        },
        body,
        cache: "no-store",
      });
      return { status: r.status, retryAfter: r.headers.get("retry-after"), text: () => r.text().catch(() => "") };
    });
    if (res.status >= 200 && res.status < 300) return "sent";
    const text = await res.text();
    const result = classifyResendResponse(res.status, text);
    if (result === "failed") console.error("Resend error", res.status, text);
    return result;
  } catch (e) {
    console.error("Resend request failed", e);
    return "failed";
  }
}
