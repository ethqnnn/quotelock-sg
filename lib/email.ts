import "server-only";

import { serverEnv } from "./env";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend idempotency key: the same key within 24h sends only once (safe cron retries). */
  idempotencyKey?: string;
}

/** Sends through the Resend REST API. Returns false (and logs) instead of throwing. */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  let apiKey: string;
  try {
    apiKey = serverEnv.resendApiKey();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return false;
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
    if (!res.ok) {
      console.error("Resend error", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (e) {
    console.error("Resend request failed", e);
    return false;
  }
}
