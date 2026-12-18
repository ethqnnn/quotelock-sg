import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/db/auth";
import { signedProofUrl } from "@/lib/db/proofs";
import { getMyQuote } from "@/lib/db/quotes";

/**
 * "See screenshot": the contractor's own quote only (getMyQuote reads through RLS), then a signed
 * link to the private bucket that works for 2 minutes. The file itself is never public.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/proof/[id]">) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=/app/proof/${encodeURIComponent(id)}`, request.url));

  const quote = await getMyQuote(id);
  if (!quote?.proof_path) return new NextResponse("No screenshot for this job. Screenshots are deleted 90 days after upload.", { status: 404 });
  const url = await signedProofUrl(quote.proof_path);
  if (!url) return new NextResponse("The screenshot could not be opened. Please try again.", { status: 502 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
