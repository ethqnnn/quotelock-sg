import "server-only";

import { generatePublicId } from "@/lib/ids";
import { normalizeQuote } from "@/lib/quote-fields";
import { holdsSlot, type Slot } from "@/lib/slots";
import type { QuotePatch } from "@/lib/status";
import type { NewQuoteInput, Quote, QuoteStatus } from "@/lib/types";
import { requireUser } from "./auth";
import { createUserClient } from "./client";

/** Fills columns a database without migrations 0005 to 0007 does not return. */
const withSlot = normalizeQuote;

/** All of the signed-in contractor's quotes, newest first. RLS limits rows to the owner. */
export async function listMyQuotes(limit = 500): Promise<Quote[]> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("quotes")
    .select("*")
    .eq("owner_id", user.id)
    .order("sent_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load your jobs: ${error.message}`);
  return ((data ?? []) as Quote[]).map(withSlot);
}

export async function getMyQuote(id: string): Promise<Quote | null> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase.from("quotes").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (error) throw new Error(`Could not load the job: ${error.message}`);
  return data ? withSlot(data as Quote) : null;
}

/** Is this slot held or locked by another of the contractor's quotes? Same rule as the board and reslot_quote. */
export async function isMySlotTaken(slot: Slot, now = new Date()): Promise<boolean> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("quotes")
    .select("*")
    .eq("owner_id", user.id)
    .eq("slot_date", slot.date)
    .eq("slot_window", slot.window);
  if (error) throw new Error(`Could not check the slot: ${error.message}`);
  return ((data ?? []) as Quote[]).map(normalizeQuote).some((q) => holdsSlot(q, now));
}

export class FreeLimitError extends Error {
  constructor() {
    super("FREE_LIMIT_REACHED");
  }
}

export async function createQuote(input: NewQuoteInput): Promise<Quote> {
  const user = await requireUser();
  const supabase = await createUserClient();
  // Retry on the (astronomically unlikely) id collision.
  // Slot columns are only sent when set, so a quote without a structured slot still saves on a
  // database where migration 0005 has not been run yet.
  // The same for the language (migration 0006): without it, the database picks the contractor's.
  const { slot_date, slot_window, customer_language, ...rest } = input;
  const row = {
    ...rest,
    ...(slot_date && slot_window ? { slot_date, slot_window } : {}),
    ...(customer_language ? { customer_language } : {}),
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase
      .from("quotes")
      .insert({ ...row, id: generatePublicId(), owner_id: user.id })
      .select("*")
      .single();
    if (!error) return withSlot(data as Quote);
    if (error.message.includes("FREE_LIMIT_REACHED")) throw new FreeLimitError();
    if (error.code !== "23505") throw new Error(`Could not save the quote: ${error.message}`);
  }
  throw new Error("Could not save the quote. Please try again.");
}

/**
 * Apply a status-machine patch to one of the owner's quotes. The `expectedStatus` guard makes the
 * update a compare-and-set, so two taps (or a customer tap racing the owner) cannot skip a state.
 */
export async function updateMyQuoteStatus(id: string, expectedStatus: QuoteStatus, patch: QuotePatch): Promise<Quote | null> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("quotes")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", user.id)
    .eq("status", expectedStatus)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`Could not update the job: ${error.message}`);
  return data ? withSlot(data as Quote) : null;
}

/**
 * "Remind" in Repeat business: stamps the customer's latest completed quote (migration 0009), which
 * hides them from "due for a service" for 30 days. RLS and the column grant limit this to the owner.
 */
export async function markMyQuoteReminded(id: string, now = new Date()): Promise<Quote | null> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("quotes")
    .update({ service_reminded_at: now.toISOString() })
    .eq("id", id)
    .eq("owner_id", user.id)
    .eq("status", "completed")
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`Could not save the reminder: ${error.message}`);
  return data ? withSlot(data as Quote) : null;
}

export async function recordChase(id: string, currentCount: number): Promise<void> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { error } = await supabase
    .from("quotes")
    .update({ chase_count: currentCount + 1, last_chased_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", user.id);
  if (error) throw new Error(`Could not record the chase: ${error.message}`);
}
