"use client";

import { useMemo } from "react";
import { AppPage, AppShell, PageHeader } from "@/components/app/app-shell";
import { RoutesProvider } from "@/components/app/routes";
import { DemoI18n } from "@/components/i18n/demo-i18n";
import { DEFAULT_PRESETS } from "@/lib/presets";
import type { Profile } from "@/lib/types";
import { SettingsForm } from "@/app/app/settings/settings-form";

/** The settings form on a sample profile (no account behind it). */
export function SettingsHarness({ warrantyDays, depositPercent }: { warrantyDays: number; depositPercent: number }) {
  const profile = useMemo<Profile>(
    () => ({
      id: "dev",
      email: "owner@example.com",
      company_name: "Apex Aircon Servicing Pte Ltd",
      uen: "202234567K",
      paynow_proxy_type: "uen",
      paynow_proxy_value: "202234567K",
      business_whatsapp: "6581234567",
      google_review_url: null,
      default_warranty_days: warrantyDays,
      gst_registered: false,
      gst_reg_no: null,
      uen_verified: false,
      uen_verified_name: null,
      subscription_status: "free",
      subscription_plan: null,
      past_due_since: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      free_jobs_used: 3,
      service_chips: [],
      deposit_percent: depositPercent,
      service_presets: [...DEFAULT_PRESETS],
      next_invoice_no: 4,
      ui_language: "en",
      digest_enabled: true,
      referral_code: null,
      referred_by: null,
      referral_credited: false,
      created_at: new Date(0).toISOString(),
    }),
    [warrantyDays, depositPercent],
  );
  const routes = useMemo(() => ({ href: () => "/dev/settings", go: () => undefined }), []);
  return (
    <DemoI18n>
      <RoutesProvider routes={routes}>
        <AppShell businessName={profile.company_name ?? ""} demo={{ view: "home", signupHref: "/login" }}>
          <AppPage>
            <PageHeader title="Settings" subtitle={profile.email ?? undefined} back="home" />
            <SettingsForm profile={profile} />
          </AppPage>
        </AppShell>
      </RoutesProvider>
    </DemoI18n>
  );
}
