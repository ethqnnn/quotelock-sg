import { CreditCard, Download, Gift, LogOut, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { CopyButton } from "@/components/ui/copy-button";
import { SettingsLanguage } from "./settings-language";
import { graceDaysLeft } from "@/lib/billing";
import { publicEnv } from "@/lib/env";
import { dict, toLang, type Dict } from "@/lib/i18n";
import { referralLink, referralShareMessage } from "@/lib/referral";
import { requireProfile } from "@/lib/db/auth";
import { FREE_JOB_LIMIT } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";
import type { Profile } from "@/lib/types";
import { waLink } from "@/lib/whatsapp";
import { DeleteAccountForm } from "./delete-account-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

function planText(p: Profile, nowMs: number, t: Dict["settings"]): string {
  const plan = p.subscription_plan === "annual" ? t.planAnnual : p.subscription_plan === "monthly" ? t.planMonthly : t.planPaid;
  const used = Math.min(p.free_jobs_used, FREE_JOB_LIMIT);
  switch (p.subscription_status) {
    case "active":
      return t.planActive(plan);
    case "trialing":
      return t.planTrial(plan);
    case "past_due": {
      const days = graceDaysLeft(p.past_due_since, new Date(nowMs));
      return days > 0 ? t.planFailed(plan, days) : t.planOverdue(plan);
    }
    case "canceled":
      return t.planCancelled(used, FREE_JOB_LIMIT);
    default:
      return t.planFree(used, FREE_JOB_LIMIT);
  }
}

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const sp = await searchParams;
  const paidish = ["active", "trialing", "past_due"].includes(profile.subscription_status);
  const lang = toLang(profile.ui_language);
  const all = dict(lang);
  const t = all.settings;

  return (
    <AppPage>
      <PageHeader title={t.title} subtitle={profile.email ?? undefined} back="home" />

      <SettingsLanguage />

      <SettingsForm profile={profile} />

      <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="billing-title">
        <h2 id="billing-title" className="flex items-center gap-2 text-section font-bold">
          <CreditCard size={18} aria-hidden /> {t.billing}
        </h2>
        <p className="text-base">{planText(profile, nowMs, t)}</p>
        {sp.billing === "error" && (
          <p className="text-secondary font-medium text-red" role="alert">
            {t.billingError}
          </p>
        )}
        {profile.stripe_customer_id && (
          <form action="/api/billing/portal" method="post">
            <button type="submit" className="btn btn-tonal w-full">
              {t.manageBilling}
            </button>
            <p className="mt-2 text-secondary text-sub">{t.manageNote}</p>
          </form>
        )}
        {!paidish && (
          <Link href="/app/upgrade" className="btn btn-tonal w-full">
            {t.upgradeFrom}
          </Link>
        )}
      </section>

      {profile.referral_code && (
        <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="referral-title">
          <h2 id="referral-title" className="flex items-center gap-2 text-section font-bold">
            <Gift size={18} aria-hidden /> {t.referTitle}
          </h2>
          <p className="text-secondary text-sub">{t.referBody}</p>
          <input
            className="input text-secondary"
            value={referralLink(publicEnv.siteUrl(), profile.referral_code)}
            readOnly
            aria-label={t.referAria}
          />
          <div className="grid grid-cols-2 gap-2">
            <CopyButton text={referralLink(publicEnv.siteUrl(), profile.referral_code)} label={t.copyLink} />
            <a
              href={waLink(null, referralShareMessage(referralLink(publicEnv.siteUrl(), profile.referral_code)))}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-tonal"
            >
              <MessageCircle size={18} aria-hidden /> {t.share}
            </a>
          </div>
        </section>
      )}

      <section className="mt-8 flex flex-col gap-4 border-t border-line pt-7" aria-labelledby="data-title">
        <h2 id="data-title" className="font-bold">
          {t.dataTitle}
        </h2>
        <p className="text-secondary text-sub">{t.exportNote}</p>
        <a href="/api/export" className="btn btn-tonal w-full" download>
          <Download size={18} aria-hidden /> {t.exportBtn}
        </a>
        <DeleteAccountForm hasSubscription={paidish} />
        <p className="text-secondary text-sub">
          {t.legalBefore}{" "}
          <Link href="/terms" className="underline">
            {t.terms}
          </Link>{" "}
          {t.and}{" "}
          <Link href="/privacy" className="underline">
            {t.privacy}
          </Link>
          {t.legalOr}{" "}
          <Link href="/support" className="underline">
            {t.help}
          </Link>
          {lang === "zh" ? "。" : "."}
        </p>
      </section>

      <form action="/auth/signout" method="post" className="mt-4">
        <button type="submit" className="btn btn-tonal w-full">
          <LogOut size={18} aria-hidden /> {all.nav.signOut}
        </button>
      </form>
    </AppPage>
  );
}
