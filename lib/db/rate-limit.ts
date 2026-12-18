import "server-only";

import { headers } from "next/headers";
import { createAdminClient } from "./client";

/** Best-effort client IP on Vercel (x-forwarded-for is set by the platform). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}

/**
 * Fixed-window rate limit stored in Postgres, so it holds across serverless instances.
 * Fails open if the database call errors: a rate limiter outage must not block payments.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  return rateLimitKey(`${bucket}:${await clientIp()}`, limit, windowSeconds);
}

/** The same limit on a key of our choosing, e.g. per account instead of per IP. Also fails open. */
export async function rateLimitKey(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("rate_limit_hit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate_limit_hit failed", error.message);
    return true;
  }
  return data === true;
}
