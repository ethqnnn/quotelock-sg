import "server-only";

import { createAdminClient } from "./client";

/**
 * Light analytics. "first_*", "signup" and "upgrade" are recorded at most once per user (unique
 * index in 0002_stage3.sql), so callers may log them every time without checking first.
 * "signup" is written by the database signup trigger; "demo_opened" by record_prospect_open().
 */
export type EventType = "signup" | "first_quote_sent" | "first_deposit_confirmed" | "upgrade" | "demo_opened";

export const FUNNEL_EVENTS = ["signup", "first_quote_sent", "first_deposit_confirmed", "upgrade"] as const;

/** Never throws: analytics must not break the action that triggered it. */
export async function logEvent(type: EventType, refs: { userId?: string | null; quoteId?: string | null; prospectId?: string | null }): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("events")
      .insert({ type, user_id: refs.userId ?? null, quote_id: refs.quoteId ?? null, prospect_id: refs.prospectId ?? null });
    // 23505: already recorded for this user, which is the point of "first".
    if (error && error.code !== "23505") console.error(`logEvent ${type} failed`, error.message);
  } catch (e) {
    console.error(`logEvent ${type} failed`, e);
  }
}
