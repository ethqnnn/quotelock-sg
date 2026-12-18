import { NextResponse, type NextRequest } from "next/server";
import { getMyProfile, getSessionUser } from "@/lib/db/auth";
import { getMyQuote, recordChase } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { balanceChaseMessage, chaseMessage, waLink } from "@/lib/whatsapp";

/**
 * One-tap chase links from the morning digest email. Requires the contractor's session (the proxy
 * sends signed-out visitors to /login first), records the chase, then opens WhatsApp.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/chase/[id]">) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=/app/chase/${encodeURIComponent(id)}`, request.url));

  const [quote, profile] = await Promise.all([getMyQuote(id), getMyProfile()]);
  if (!quote || !profile) return NextResponse.redirect(new URL("/app", request.url));

  const link = `${publicEnv.siteUrl()}/q/${quote.id}`;
  const companyName = profile.company_name ?? "";

  if (request.nextUrl.searchParams.get("kind") === "balance") {
    if (quote.status !== "unpaid_balance") return NextResponse.redirect(new URL("/app?tab=unpaid", request.url));
    const text = balanceChaseMessage({ customerName: quote.customer_name, companyName, totalCents: quote.total_cents, depositCents: quote.deposit_cents, link, warrantyDays: quote.warranty_days });
    return NextResponse.redirect(waLink(quote.customer_phone, text));
  }

  if (quote.status !== "pending") return NextResponse.redirect(new URL("/app", request.url));
  const text = chaseMessage(quote.chase_count, {
    customerName: quote.customer_name,
    companyName,
    serviceScope: quote.service_scope,
    proposedSlot: quote.proposed_slot,
    link,
  });
  await recordChase(quote.id, quote.chase_count);
  return NextResponse.redirect(waLink(quote.customer_phone, text));
}
