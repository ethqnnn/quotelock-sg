import { CreditCard, Download, Gift, LogOut, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { CopyButton } from "@/components/ui/copy-button";
import { graceDaysLeft } from "@/lib/billing";
import { publicEnv } from "@/lib/env";
import { referralLink, referralShareMessage } from "@/lib/referral";
import { requireProfile } from "@/lib/db/auth";
import { FREE_JOB_LIMIT } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";
import type { Profile } from "@/lib/types";
import { waLink } from "@/lib/whatsapp";
import { DeleteAccountForm } from "./delete-account-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

function planText(p: Profile, nowMs: number): string {
  const plan = p.subscription_plan === "annual" ? "Annual (S$390/year)" : p.subscription_plan === "monthly" ? "Monthly" : "Paid";
  switch (p.subscription_status) {
    case "active":
      return `${plan} plan, active.`;
    case "trialing":
      return `${plan} plan, trial.`;
    case "past_due": {
      const days = graceDaysLeft(p.past_due_since, new Date(nowMs));
      return days > 0 ? `${plan} plan. Payment failed: ${days} day(s) left to update your card.` : `${plan} plan. Payment overdue: new quotes paused.`;
    }
    case "canceled":
      return `Subscription cancelled. Free plan: ${Math.min(p.free_jobs_used, FREE_JOB_LIMIT)} of ${FREE_JOB_LIMIT} free jobs used.`;
    default:
      return `Free plan: ${Math.min(p.free_jobs_used, FREE_JOB_LIMIT)} of ${FREE_JOB_LIMIT} free jobs used.`;
  }
}

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const sp = await searchParams;
  const paidish = ["active", "trialing", "past_due"].includes(profile.subscription_status);

  return (
    <AppPage>
      <PageHeader title="Settings" subtitle={profile.email ?? undefined} back="home" />

      <SettingsForm profile={profile} />

      <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="billing-title">
        <h2 id="billing-title" className="flex items-center gap-2 text-section font-bold">
          <CreditCard size={18} aria-hidden /> Billing
        </h2>
        <p className="text-base">{planText(profile, nowMs)}</p>
        {sp.billing === "error" && (
          <p className="text-secondary font-medium text-red" role="alert">
            We could not open the billing page. Please try again in a minute.
          </p>
        )}
        {profile.stripe_customer_id && (
          <form action="/api/billing/portal" method="post">
            <button type="submit" className="btn btn-tonal w-full">
              Manage billing, cancel or change plan
            </button>
            <p className="mt-2 text-secondary text-sub">
              Opens Stripe&apos;s secure billing page: update your card, download invoices, switch plan or cancel.
            </p>
          </form>
        )}
        {!paidish && (
          <Link href="/app/upgrade" className="btn btn-tonal w-full">
            Upgrade from S$39/month
          </Link>
        )}
      </section>

      {profile.referral_code && (
        <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="referral-title">
          <h2 id="referral-title" className="flex items-center gap-2 text-section font-bold">
            <Gift size={18} aria-hidden /> Refer a contractor, get a free month
          </h2>
          <p className="text-secondary text-sub">
            Share your link. When a contractor who signs up with it starts a paid plan, we credit you S$39 (one month). It comes
            off your next bill automatically.
          </p>
          <input
            className="input text-secondary"
            value={referralLink(publicEnv.siteUrl(), profile.referral_code)}
            readOnly
            aria-label="Your referral link"
          />
          <div className="grid grid-cols-2 gap-2">
            <CopyButton text={referralLink(publicEnv.siteUrl(), profile.referral_code)} label="Copy link" />
            <a
              href={waLink(null, referralShareMessage(referralLink(publicEnv.siteUrl(), profile.referral_code)))}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-tonal"
            >
              <MessageCircle size={18} aria-hidden /> Share
            </a>
          </div>
        </section>
      )}

      <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="data-title">
        <h2 id="data-title" className="font-bold">
          Your data
        </h2>
        <p className="text-secondary text-sub">Download every job as a spreadsheet (opens in Excel or Google Sheets).</p>
        <a href="/api/export" className="btn btn-tonal w-full" download>
          <Download size={18} aria-hidden /> Export my data (CSV)
        </a>
        <DeleteAccountForm hasSubscription={paidish} />
        <p className="text-secondary text-sub">
          Read our <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>,
          or get <Link href="/support" className="underline">help</Link>.
        </p>
      </section>

      <form action="/auth/signout" method="post" className="mt-4">
        <button type="submit" className="btn btn-tonal w-full">
          <LogOut size={18} aria-hidden /> Sign out
        </button>
      </form>
    </AppPage>
  );
}
