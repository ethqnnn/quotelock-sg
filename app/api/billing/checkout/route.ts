import { NextResponse, type NextRequest } from "next/server";
import { getMyProfile, getSessionUser } from "@/lib/db/auth";
import { getOrCreateStripeCustomer } from "@/lib/db/billing";
import { publicEnv } from "@/lib/env";
import { getStripe, priceForPlan, type Plan } from "@/lib/stripe";

/** Starts a Stripe Checkout session for the signed-in contractor. Form POST from /app/upgrade. */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/upgrade", request.url), { status: 303 });
  const profile = await getMyProfile();
  if (!profile) return NextResponse.redirect(new URL("/onboarding", request.url), { status: 303 });

  const form = await request.formData();
  const plan: Plan = form.get("plan") === "annual" ? "annual" : "monthly";
  const site = publicEnv.siteUrl();

  try {
    const customer = await getOrCreateStripeCustomer(profile);
    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: profile.id,
      line_items: [{ price: priceForPlan(plan), quantity: 1 }],
      // The S$29 founder price is a Stripe promotion code entered on the Checkout page.
      allow_promotion_codes: true,
      subscription_data: { metadata: { user_id: profile.id, plan } },
      metadata: { user_id: profile.id, plan },
      success_url: `${site}/app?upgraded=1`,
      cancel_url: `${site}/app/upgrade?cancelled=1`,
    });
    if (!session.url) throw new Error("Stripe did not return a Checkout URL");
    return NextResponse.redirect(session.url, { status: 303 });
  } catch (e) {
    console.error("checkout failed", e);
    return NextResponse.redirect(new URL("/app/upgrade?error=checkout", request.url), { status: 303 });
  }
}
