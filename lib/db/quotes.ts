import "server-only";

import { generatePublicId } from "@/lib/ids";
import type { QuotePatch } from "@/lib/status";
import type { NewQuoteInput, Quote, QuoteStatus } from "@/lib/types";
import { requireUser } from "./auth";
import { createUserClient } from "./client";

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
  return (data ?? []) as Quote[];
}

export async function getMyQuote(id: string): Promise<Quote | null> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await supabase.from("quotes").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (error) throw new Error(`Could not load the job: ${error.message}`);
  return (data as Quote | null) ?? null;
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
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase
      .from("quotes")
      .insert({ ...input, id: generatePublicId(), owner_id: user.id })
      .select("*")
      .single();
    if (!error) return data as Quote;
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
  return (data as Quote | null) ?? null;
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
