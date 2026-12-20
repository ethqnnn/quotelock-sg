/**
 * Which jobs the app loads for a screen (Phase 8: pagination). Pure, so it can be unit tested.
 *
 * A contractor's screens all work from one list of jobs. Instead of loading every job ever sent,
 * the server loads a bounded "working set" that still gives every screen the same answer:
 *   - every open job (waiting, says paid, booked, balance owed): Needs you, the board, money owed;
 *   - the newest finished jobs (one page): the Done list, with "Show older jobs" for the rest;
 *   - jobs paid this month: the Money page's "came in this month";
 *   - for Repeat business, from a slim scan of all completed jobs: each due customer's latest
 *     completed job, and each open job's customer's earliest completed job ("Returning customer").
 */
import { customerKey, dueForService } from "./repeat";
import { sgDateString } from "./time";
import type { Quote, QuoteStatus } from "./types";

export const OPEN_STATUSES: readonly QuoteStatus[] = ["pending", "deposit_claimed", "slot_locked", "unpaid_balance"];
export const DONE_STATUSES: readonly QuoteStatus[] = ["completed", "cancelled"];
/** Finished jobs per page in the Jobs list. */
export const DONE_PAGE_SIZE = 100;
/** Rows per request when paging through everything (Supabase returns at most 1,000 per request by default). */
export const SCAN_CHUNK = 1000;

/** Where the next page starts: jobs are ordered newest first by (sent_at, id). */
export interface JobsCursor {
  sent_at: string;
  id: string;
}

export function cursorOf(q: Pick<Quote, "sent_at" | "id">): JobsCursor {
  return { sent_at: q.sent_at, id: q.id };
}

/**
 * PostgREST `or` filter for "older than the cursor" in (sent_at desc, id desc) order. Values are
 * double-quoted so the timestamp's ':' and '+' are read literally.
 */
export function olderThanFilter(c: JobsCursor): string {
  if (!/^[A-Za-z0-9_-]+$/.test(c.id) || !/^[0-9T:.+\- Z]+$/.test(c.sent_at)) throw new Error("Bad cursor.");
  const s = `"${c.sent_at}"`;
  return `sent_at.lt.${s},and(sent_at.eq.${s},id.lt.${c.id})`;
}

/** Start of the current Singapore month, as an ISO timestamp. */
export function sgMonthStartIso(now: Date): string {
  return `${sgDateString(now).slice(0, 7)}-01T00:00:00+08:00`;
}

/** The slim columns of a completed job that Repeat business needs. */
export const REPEAT_COLUMNS = "id, customer_name, customer_phone, status, sent_at, job_done_at, fully_paid_at, service_reminded_at";
export type RepeatRow = Pick<
  Quote,
  "id" | "customer_name" | "customer_phone" | "status" | "sent_at" | "job_done_at" | "fully_paid_at" | "service_reminded_at"
>;

function doneTime(q: RepeatRow): number | null {
  const v = q.job_done_at ?? q.fully_paid_at;
  return v ? new Date(v).getTime() : null;
}

/**
 * Ids of completed jobs that must be in the working set so Repeat business and "Returning customer"
 * give the same answer as with every job loaded: each due customer's latest completed job, and the
 * earliest completed job of every customer who has an open job.
 */
export function repeatIdsToLoad(completed: RepeatRow[], open: RepeatRow[], now: Date): string[] {
  const ids = new Set<string>();
  for (const d of dueForService([...completed, ...open], now)) ids.add(d.last.id);

  const openKeys = new Set(open.map((q) => customerKey(q)));
  const earliest = new Map<string, { id: string; t: number }>();
  for (const q of completed) {
    const t = doneTime(q);
    if (t === null) continue;
    const k = customerKey(q);
    if (!openKeys.has(k)) continue;
    const cur = earliest.get(k);
    if (!cur || t < cur.t) earliest.set(k, { id: q.id, t });
  }
  for (const e of earliest.values()) ids.add(e.id);
  return [...ids];
}

/** Merges lists of jobs, keeping the first copy of each id. */
export function mergeJobs<T extends { id: string }>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const list of lists) {
    for (const q of list) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      out.push(q);
    }
  }
  return out;
}

export type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Pages through every row of a query, newest first, SCAN_CHUNK at a time, using the (sent_at, id)
 * cursor so rows added meanwhile never shift a page. `page(after)` must return the next SCAN_CHUNK
 * rows older than `after` (or the newest when null). Stops at `max` rows.
 */
export async function scanAll<T extends { sent_at: string; id: string }>(page: (after: JobsCursor | null) => Page<T>, max: number): Promise<T[]> {
  const out: T[] = [];
  let after: JobsCursor | null = null;
  while (out.length < max) {
    const { data, error } = await page(after);
    if (error) throw new Error(`Could not load your jobs: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < SCAN_CHUNK) break;
    after = cursorOf(rows[rows.length - 1]);
  }
  return out.slice(0, max);
}
