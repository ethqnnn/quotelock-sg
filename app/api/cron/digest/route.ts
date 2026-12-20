import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { claimDigest, listDigestRecipients, releaseDigest } from "@/lib/db/digest";
import { purgeOldProofs } from "@/lib/db/proofs";
import { runDigest } from "@/lib/digest-run";
import { sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { sgDateString } from "@/lib/time";

// Never cache or prerender: every cron call must run the digest fresh.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Morning digest, plus deleting payment screenshots older than 90 days. Scheduled twice in vercel.json:
 * 01:00 UTC (09:00 Singapore) and a catch-up at 02:00 UTC. Vercel Hobby only promises the hour, so each
 * run starts somewhere in its hour. Neither depends on the other: whichever runs, anyone already
 * emailed that Singapore day is skipped, so the catch-up only reaches contractors the first run did not
 * get to before its time budget (lib/digest-run.ts). Both also run the screenshot clean-up, which is
 * safe to repeat.
 * Skips contractors with nothing to chase. At most one digest per contractor per Singapore day:
 * claimed in the database (profiles.last_digest_on) before sending, plus a Resend idempotency key.
 * See lib/digest-run.ts.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const summary = await runDigest(
    { recipients: await listDigestRecipients(), day: sgDateString(now), now, siteUrl: publicEnv.siteUrl() },
    { claim: claimDigest, release: releaseDigest, send: sendEmail },
  );

  // Payment screenshots are kept 90 days (Step D). A failure here never blocks the digest.
  const proofsDeleted = await purgeOldProofs(now).catch((e) => {
    console.error("purgeOldProofs failed", e instanceof Error ? e.message : e);
    return 0;
  });

  return NextResponse.json({ ...summary, proofsDeleted });
}
