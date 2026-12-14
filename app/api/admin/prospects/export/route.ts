import { NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/db/admin";
import { getSessionUser } from "@/lib/db/auth";
import { listProspects } from "@/lib/db/prospects";
import { toCsv } from "@/lib/csv";
import { publicEnv } from "@/lib/env";
import { demoLink, prospectStatus, PROSPECT_STATUS_LABEL } from "@/lib/prospects";
import { sgDateString } from "@/lib/time";

/** Founder-only CSV export of all prospects with their status and demo link. */
export async function GET() {
  const user = await getSessionUser();
  if (!user || !isAdminEmail(user.email)) return new NextResponse("Not found", { status: 404 });

  const prospects = await listProspects();
  const site = publicEnv.siteUrl();
  const csv = toCsv(
    ["company", "uen", "phone", "email", "reviewUrl", "trade", "status", "contacted_at", "first_opened_at", "open_count", "signed_up", "demo_link", "created_at"],
    prospects.map((p) => [
      p.company,
      p.uen,
      p.phone,
      p.email,
      p.review_url,
      p.trade,
      PROSPECT_STATUS_LABEL[prospectStatus(p)],
      p.contacted_at,
      p.first_opened_at,
      p.open_count,
      p.signed_up ? "yes" : "no",
      demoLink(site, p),
      p.created_at,
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="quotelock-prospects-${sgDateString(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
