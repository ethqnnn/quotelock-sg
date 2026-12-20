/**
 * The morning digest loop. Pure: the database and email calls are passed in, so the "never two
 * digests on the same Singapore day" rules can be unit tested.
 *
 * For each contractor:
 *   1. Already sent today (last_digest_on >= today)      -> alreadySent, nothing sent.
 *   2. Nothing to chase                                   -> skipped, no claim made.
 *   3. Claim today in the database (compare-and-set). Lost the claim to another run -> alreadySent.
 *   4. Send with the Resend idempotency key `digest-<id>-<day>`:
 *        sent      -> sent
 *        duplicate -> alreadySent (Resend already has this key: it went out once), claim kept
 *        failed    -> failed, and the claim is given back so a later run today can retry
 * A database error while claiming counts as failed and sends nothing: a missed digest is
 * better than a second one.
 *
 * Pacing (Phase 8): at most SENDS_PER_SECOND emails a second, under Resend's 10 per second per team,
 * leaving room for "says paid" alerts sent meanwhile. The run stops starting new emails after
 * TIME_BUDGET_MS (the cron function is cut off at 60s) and reports the rest as notReached. The
 * second daily run in vercel.json picks them up; anyone already emailed today is skipped (rule 1
 * and the claim), so it is safe at any time and as often as it runs.
 */
export const SENDS_PER_SECOND = 5;
export const TIME_BUDGET_MS = 50_000;
import type { DigestRecipient } from "@/lib/db/digest";
import { buildDigestEmail } from "@/lib/email-templates";
import type { SendResult } from "@/lib/send-result";

export interface DigestDeps {
  claim: (id: string, day: string) => Promise<boolean>;
  release: (id: string, day: string, previous: string | null) => Promise<void>;
  send: (msg: { to: string; subject: string; html: string; text: string; idempotencyKey: string }) => Promise<SendResult>;
  log?: (message: string, error?: unknown) => void;
  /** For tests: a fake clock and sleep. */
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface DigestSummary {
  day: string;
  recipients: number;
  sent: number;
  /** Nothing to chase today. */
  skipped: number;
  /** A digest already went out to this contractor today. Not a failure. */
  alreadySent: number;
  /** Genuine failures (email provider error, network, database). */
  failed: number;
  /** Not looked at because the time budget ran out: the next run handles them. */
  notReached: number;
}

export function digestIdempotencyKey(id: string, day: string): string {
  return `digest-${id}-${day}`;
}

export async function runDigest(
  { recipients, day, now, siteUrl }: { recipients: DigestRecipient[]; day: string; now: Date; siteUrl: string },
  deps: DigestDeps,
): Promise<DigestSummary> {
  const log = deps.log ?? ((m, e) => console.error(m, e ?? ""));
  const summary: DigestSummary = { day, recipients: recipients.length, sent: 0, skipped: 0, alreadySent: 0, failed: 0, notReached: 0 };
  const clock = deps.clock ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const started = clock();
  const gapMs = 1000 / SENDS_PER_SECOND;
  let lastSendAt = -Infinity;

  for (const [i, r] of recipients.entries()) {
    if (clock() - started >= TIME_BUDGET_MS) {
      summary.notReached = recipients.length - i;
      break;
    }
    // YYYY-MM-DD strings compare correctly as text.
    if (r.last_digest_on && r.last_digest_on >= day) {
      summary.alreadySent++;
      continue;
    }

    const email = buildDigestEmail({ companyName: r.company_name, quotes: r.quotes, siteUrl, now });
    if (!email) {
      summary.skipped++;
      continue;
    }

    let claimed: boolean;
    try {
      claimed = await deps.claim(r.id, day);
    } catch (e) {
      log(`digest: claim failed for ${r.id}`, e);
      summary.failed++;
      continue;
    }
    if (!claimed) {
      summary.alreadySent++;
      continue;
    }

    const wait = lastSendAt + gapMs - clock();
    if (wait > 0) await sleep(wait);
    lastSendAt = clock();

    let result: SendResult;
    try {
      result = await deps.send({ to: r.email, ...email, idempotencyKey: digestIdempotencyKey(r.id, day) });
    } catch (e) {
      log(`digest: send threw for ${r.id}`, e);
      result = "failed";
    }
    if (result === "sent") {
      summary.sent++;
    } else if (result === "duplicate") {
      summary.alreadySent++;
    } else {
      summary.failed++;
      try {
        await deps.release(r.id, day, r.last_digest_on);
      } catch (e) {
        // The contractor misses today's digest rather than risking a second one.
        log(`digest: release failed for ${r.id}`, e);
      }
    }
  }

  return summary;
}
