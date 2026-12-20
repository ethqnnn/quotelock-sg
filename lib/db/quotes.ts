import "server-only";

import { generatePublicId } from "@/lib/ids";
import { normalizeQuote } from "@/lib/quote-fields";
import { holdsSlot, type Slot } from "@/lib/slots";
import {
  cursorOf,
  scanAll,
  type Page,
  DONE_PAGE_SIZE,
  DONE_STATUSES,
  mergeJobs,
  olderThanFilter,
  OPEN_STATUSES,
  REPEAT_COLUMNS,
  repeatIdsToLoad,
  SCAN_CHUNK,
  sgMonthStartIso,
  type JobsCursor,
  type RepeatRow,
} from "@/lib/working-set";
import type { QuotePatch } from "@/lib/status";
import type { NewQuoteInput, Quote, QuoteStatus } from "@/lib/types";
import { requireUser } from "./auth";
import { createUserClient } from "./client";

/** Fills columns a database without migrations 0005 to 0007 does not return. */
const withSlot = normalizeQuote;

/** Newest first by (sent_at, id), starting after the cursor when there is one. */
function newestFirst<B extends { order: (c: string, o: { ascending: boolean }) => B; or: (f: string) => B }>(q: B, after: JobsCursor | null): B {
  const ordered = q.order("sent_at", { ascending: false }).order("id", { ascending: false });
  return after ? ordered.or(olderThanFilter(after)) : ordered;
}

export interface WorkingSet {
  quotes: Quote[];
  /** How many finished (paid or cancelled) jobs the contractor has in all. */
  doneTotal: number;
  /** Where "Show older jobs" continues, or null when every finished job is loaded. */
  olderCursor: JobsCursor | null;
}

/**
 * The jobs a dashboard screen needs (lib/working-set.ts explains the parts). RLS limits every row to
 * the owner. `repeat` adds Repeat business and "Returning customer" (Home and the Jobs list).
 */
export async function loadMyWorkingSet({ repeat = false, now = new Date() }: { repeat?: boolean; now?: Date } = {}): Promise<WorkingSet> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const mine = (cols = "*") => supabase.from("quotes").select(cols).eq("owner_id", user.id);

  const [open, done, month] = await Promise.all([
    scanAll<Quote>((after) => newestFirst(mine().in("status", [...OPEN_STATUSES]), after).limit(SCAN_CHUNK) as unknown as Page<Quote>, 5000),
    supabase
      .from("quotes")
      .select("*", { count: "exact" })
      .eq("owner_id", user.id)
      .in("status", [...DONE_STATUSES])
      .order("sent_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(DONE_PAGE_SIZE),
    (() => {
      const start = sgMonthStartIso(now);
      return mine().or(`deposit_confirmed_at.gte."${start}",fully_paid_at.gte."${start}"`).limit(SCAN_CHUNK);
    })(),
  ]);
  if (done.error) throw new Error(`Could not load your jobs: ${done.error.message}`);
  if (month.error) throw new Error(`Could not load your jobs: ${month.error.message}`);
  const doneRows = (done.data ?? []) as unknown as Quote[];

  let extra: Quote[] = [];
  if (repeat) {
    const completed = await scanAll<RepeatRow>(
      (after) => newestFirst(mine(REPEAT_COLUMNS).eq("status", "completed"), after).limit(SCAN_CHUNK) as unknown as Page<RepeatRow>,
      50_000,
    );
    const loaded = new Set([...open, ...doneRows, ...((month.data ?? []) as unknown as Quote[])].map((q) => q.id));
    const ids = repeatIdsToLoad(completed, open.map(normalizeQuote), now).filter((id) => !loaded.has(id));
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await mine().in("id", ids.slice(i, i + 200));
      if (error) throw new Error(`Could not load your jobs: ${error.message}`);
      extra = extra.concat((data ?? []) as unknown as Quote[]);
    }
  }

  const doneTotal = done.count ?? doneRows.length;
  return {
    quotes: mergeJobs(open, doneRows, (month.data ?? []) as unknown as Quote[], extra).map(withSlot),
    doneTotal,
    olderCursor: doneRows.length === DONE_PAGE_SIZE && doneTotal > DONE_PAGE_SIZE ? cursorOf(doneRows[doneRows.length - 1]) : null,
  };
}

/** "Show older jobs": the next page of finished jobs after the cursor. */
export async function listMyOlderDoneJobs(after: JobsCursor): Promise<{ quotes: Quote[]; olderCursor: JobsCursor | null }> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const { data, error } = await newestFirst(
    supabase.from("quotes").select("*").eq("owner_id", user.id).in("status", [...DONE_STATUSES]),
    after,
  ).limit(DONE_PAGE_SIZE);
  if (error) throw new Error(`Could not load your jobs: ${error.message}`);
  const rows = (data ?? []) as unknown as Quote[];
  return { quotes: rows.map(withSlot), olderCursor: rows.length === DONE_PAGE_SIZE ? cursorOf(rows[rows.length - 1]) : null };
}

/** Every job the contractor owns, newest first, for the export. Never cut off at 1,000 rows. */
export async function listAllMyQuotes(): Promise<Quote[]> {
  const user = await requireUser();
  const supabase = await createUserClient();
  const rows = await scanAll<Quote>(
    (after) => newestFirst(supabase.from("quotes").select("*").eq("owner_id", user.id), after).limit(SCAN_CHUNK) as unknown as Page<Quote>,
    1_000_000,
  );
  return rows.map(withSlot);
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

/** The database refused a free quote because the account's email is not in the identity ledger (0010). */
export class IdentityNotReadyError extends Error {
  constructor() {
    super("IDENTITY_NOT_READY");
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
    if (error.message.includes("IDENTITY_NOT_READY")) throw new IdentityNotReadyError();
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
