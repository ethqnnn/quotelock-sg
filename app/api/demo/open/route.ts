import { NextResponse, type NextRequest } from "next/server";
import { recordProspectOpen } from "@/lib/db/prospects";
import { rateLimit } from "@/lib/db/rate-limit";
import { isUuid } from "@/lib/prospects";

/**
 * A prospect opened their personalised demo. Called by the /try page from the browser (not during
 * server rendering), so WhatsApp and email link previews do not count as opens. Records
 * first_opened_at and increments open_count. Always answers 204: the demo never depends on it.
 */
export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  let p: unknown;
  try {
    p = ((await request.json()) as { p?: unknown })?.p;
  } catch {
    return done;
  }
  if (!isUuid(p)) return done;
  if (!(await rateLimit("demo-open", 30, 600))) return done;
  try {
    await recordProspectOpen(p.toLowerCase());
  } catch (e) {
    console.error("demo open tracking failed", e instanceof Error ? e.message : e);
  }
  return done;
}
