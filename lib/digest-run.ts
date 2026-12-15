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
 */
import type { DigestRecipient } from "@/lib/db/digest";
import { buildDigestEmail } from "@/lib/email-templates";
import type { SendResult } from "@/lib/send-result";

export interface DigestDeps {
  claim: (id: string, day: string) => Promise<boolean>;
  release: (id: string, day: string, previous: string | null) => Promise<void>;
  send: (msg: { to: string; subject: string; html: string; text: string; idempotencyKey: string }) => Promise<SendResult>;
  log?: (message: string, error?: unknown) => void;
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
}

export function digestIdempotencyKey(id: string, day: string): string {
  return `digest-${id}-${day}`;
}

export async function runDigest(
  { recipients, day, now, siteUrl }: { recipients: DigestRecipient[]; day: string; now: Date; siteUrl: string },
  deps: DigestDeps,
): Promise<DigestSummary> {
  const log = deps.log ?? ((m, e) => console.error(m, e ?? ""));
  const summary: DigestSummary = { day, recipients: recipients.length, sent: 0, skipped: 0, alreadySent: 0, failed: 0 };

  for (const r of recipients) {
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
