import { Check } from "lucide-react";
import type { Metadata } from "next";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { requireProfile } from "@/lib/db/auth";
import { hasPaidAccess } from "@/lib/pipeline";

export const metadata: Metadata = { title: "Upgrade" };

const FEATURES = [
  "Unlimited quotes and jobs",
  "PayNow deposit QR on every quote",
  "One-tap WhatsApp chasing",
  "Invoices and warranty cards",
];

export default async function UpgradePage({ searchParams }: PageProps<"/app/upgrade">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const paid = hasPaidAccess(profile);

  return (
    <AppPage>
      <PageHeader title="Upgrade" back="settings" />

      {sp.error && (
        <p className="mb-4 text-secondary font-medium text-red" role="alert">
          We could not open the payment page. Please try again in a minute.
        </p>
      )}
      {sp.cancelled && (
        <p className="mb-4 text-secondary text-sub" role="status">
          Checkout cancelled. You have not been charged.
        </p>
      )}

      {paid ? (
        <div className="rounded-panel bg-mist p-5">
          <p className="font-bold">You are on a paid plan. Thank you!</p>
          <p className="mt-1 text-secondary text-sub">Manage billing from Settings.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <form action="/api/billing/checkout" method="post" className="flex flex-col rounded-panel bg-mist p-5">
            <input type="hidden" name="plan" value="monthly" />
            <h2 className="text-section font-bold">Monthly</h2>
            <p className="mt-1 text-figure font-bold">
              S$39<span className="text-base font-medium text-sub">/month</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-secondary">
              {FEATURES.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pine" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-tonal w-full">
              Choose monthly
            </button>
          </form>
          <form action="/api/billing/checkout" method="post" className="flex flex-col rounded-panel bg-mist p-5 ring-2 ring-pine ring-inset">
            <input type="hidden" name="plan" value="annual" />
            <h2 className="text-section font-bold">
              Annual <span className="ml-1 rounded-full bg-tint px-2 py-0.5 text-small text-pine">2 months free</span>
            </h2>
            <p className="mt-1 text-figure font-bold">
              S$390<span className="text-base font-medium text-sub">/year</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-secondary">
              {FEATURES.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pine" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-primary w-full">
              Choose annual
            </button>
          </form>
          <p className="text-secondary text-sub sm:col-span-2">
            Have a founder code? Enter it on the payment page to lock in S$29/month for life. Payments are processed securely by
            Stripe. Cancel any time.
          </p>
        </div>
      )}
    </AppPage>
  );
}
