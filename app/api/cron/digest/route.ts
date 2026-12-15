import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { listDigestRecipients } from "@/lib/db/digest";
import { sendEmail } from "@/lib/email";
import { buildDigestEmail } from "@/lib/email-templates";
import { publicEnv } from "@/lib/env";
import { sgDateString } from "@/lib/time";

// Never cache or prerender: every cron call must run the digest fresh.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Morning digest. Scheduled in vercel.json at 01:00 UTC = 09:00 Asia/Singapore.
 * Skips contractors with nothing to chase. Idempotent per contractor per Singapore day.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const day = sgDateString(now);
  const siteUrl = publicEnv.siteUrl();
  const recipients = await listDigestRecipients();

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const r of recipients) {
    const email = buildDigestEmail({ companyName: r.company_name, quotes: r.quotes, siteUrl, now });
    if (!email) {
      skipped++;
      continue;
    }
    const ok = await sendEmail({ to: r.email, ...email, idempotencyKey: `digest-${r.id}-${day}` });
    if (ok) sent++;
    else failed++;
  }

  return NextResponse.json({ day, recipients: recipients.length, sent, skipped, failed });
}
