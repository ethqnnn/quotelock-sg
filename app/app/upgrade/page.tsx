import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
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
      <PageHeader
        title="Upgrade"
        action={
          <Link href="/app/settings" className="btn btn-ghost -mr-2 shrink-0 px-3">
            Back
          </Link>
        }
      />

      {sp.error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          We could not open the payment page. Please try again in a minute.
        </p>
      )}
      {sp.cancelled && (
        <p className="mb-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700" role="status">
          Checkout cancelled. You have not been charged.
        </p>
      )}

      {paid ? (
        <div className="card">
          <p className="font-semibold">You are on a paid plan. Thank you!</p>
          <p className="mt-1 text-sm text-slate-600">Manage billing from Settings.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <form action="/api/billing/checkout" method="post" className="card flex flex-col">
            <input type="hidden" name="plan" value="monthly" />
            <h2 className="font-bold">Monthly</h2>
            <p className="mt-1 text-3xl font-bold">
              S$39<span className="text-base font-medium text-slate-500">/month</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-sm">
              {FEATURES.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pay-600" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-primary w-full">
              Choose monthly
            </button>
          </form>
          <form action="/api/billing/checkout" method="post" className="card flex flex-col border-brand-600">
            <input type="hidden" name="plan" value="annual" />
            <h2 className="font-bold">
              Annual <span className="ml-1 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">2 months free</span>
            </h2>
            <p className="mt-1 text-3xl font-bold">
              S$390<span className="text-base font-medium text-slate-500">/year</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-sm">
              {FEATURES.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pay-600" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-primary w-full">
              Choose annual
            </button>
          </form>
          <p className="text-sm text-slate-600 sm:col-span-2">
            Have a founder code? Enter it on the payment page to lock in S$29/month for life. Payments are processed securely by
            Stripe. Cancel any time.
          </p>
        </div>
      )}
    </AppPage>
  );
}
