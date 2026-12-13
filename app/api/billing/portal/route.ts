import { NextResponse, type NextRequest } from "next/server";
import { getMyProfile, getSessionUser } from "@/lib/db/auth";
import { publicEnv } from "@/lib/env";
import { getStripe } from "@/lib/stripe";

/** Opens the Stripe Customer Portal (update card, switch plan, cancel, invoices). */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/settings", request.url), { status: 303 });
  const profile = await getMyProfile();
  if (!profile?.stripe_customer_id) return NextResponse.redirect(new URL("/app/upgrade", request.url), { status: 303 });

  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${publicEnv.siteUrl()}/app/settings`,
    });
    return NextResponse.redirect(session.url, { status: 303 });
  } catch (e) {
    console.error("portal failed", e);
    return NextResponse.redirect(new URL("/app/settings?billing=error", request.url), { status: 303 });
  }
}
