import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { getMyProfile, isOnboarded, requireUser } from "@/lib/db/auth";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  await requireUser();
  const profile = await getMyProfile();
  if (isOnboarded(profile)) redirect("/app");

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
      <Logo href="/app" />
      <h1 className="mt-6 text-2xl font-bold">Set up in 30 seconds</h1>
      <p className="mt-1 mb-6 text-slate-600">Four details and you can send your first quote.</p>
      <OnboardingForm
        initial={{
          company_name: profile?.company_name ?? "",
          uen: profile?.uen ?? "",
          business_whatsapp: profile?.business_whatsapp ?? "",
          paynow_proxy_type: profile?.paynow_proxy_type ?? "uen",
          paynow_proxy_value: profile?.paynow_proxy_value ?? "",
        }}
      />
    </main>
  );
}
