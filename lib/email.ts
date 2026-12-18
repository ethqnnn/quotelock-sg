import "server-only";

import { serverEnv } from "./server-env";
import { classifyResendResponse, type SendResult } from "./send-result";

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
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(msg.idempotencyKey ? { "Idempotency-Key": msg.idempotencyKey } : {}),
      },
      body: JSON.stringify({ from: serverEnv.emailFrom(), to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      cache: "no-store",
    });
    if (res.ok) return "sent";
    const body = await res.text().catch(() => "");
    const result = classifyResendResponse(res.status, body);
    if (result === "failed") console.error("Resend error", res.status, body);
    return result;
  } catch (e) {
    console.error("Resend request failed", e);
    return "failed";
  }
}
