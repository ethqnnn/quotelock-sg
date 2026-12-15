import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { claimDigest, listDigestRecipients, releaseDigest } from "@/lib/db/digest";
import { runDigest } from "@/lib/digest-run";
import { sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { sgDateString } from "@/lib/time";

// Never cache or prerender: every cron call must run the digest fresh.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Morning digest. Scheduled in vercel.json at 01:00 UTC = 09:00 Asia/Singapore.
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

  return NextResponse.json(summary);
}
