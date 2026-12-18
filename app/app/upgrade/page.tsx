import { Check } from "lucide-react";
import type { Metadata } from "next";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { requireProfile } from "@/lib/db/auth";
import { dict, toLang } from "@/lib/i18n";
import { hasPaidAccess } from "@/lib/pipeline";

export const metadata: Metadata = { title: "Upgrade" };

export default async function UpgradePage({ searchParams }: PageProps<"/app/upgrade">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const paid = hasPaidAccess(profile);
  const t = dict(toLang(profile.ui_language)).upgrade;

  return (
    <AppPage>
      <PageHeader title={t.title} back="settings" />

      {sp.error && (
        <p className="mb-4 text-secondary font-medium text-red" role="alert">
          {t.error}
        </p>
      )}
      {sp.cancelled && (
        <p className="mb-4 text-secondary text-sub" role="status">
          {t.cancelled}
        </p>
      )}

      {paid ? (
        <div className="rounded-panel bg-mist p-5">
          <p className="font-bold">{t.paidTitle}</p>
          <p className="mt-1 text-secondary text-sub">{t.paidSub}</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <form action="/api/billing/checkout" method="post" className="flex flex-col rounded-panel bg-mist p-5">
            <input type="hidden" name="plan" value="monthly" />
            <h2 className="text-section font-bold">{t.monthly}</h2>
            <p className="mt-1 text-figure font-bold tabular-nums">
              S$39<span className="text-base font-medium text-sub">{t.perMonth}</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-secondary">
              {t.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pine" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-tonal w-full">
              {t.chooseMonthly}
            </button>
          </form>
          <form action="/api/billing/checkout" method="post" className="flex flex-col rounded-panel bg-mist p-5 ring-2 ring-pine ring-inset">
            <input type="hidden" name="plan" value="annual" />
            <h2 className="text-section font-bold">
              {t.annual} <span className="ml-1 rounded-full bg-tint px-2 py-0.5 text-small text-pine">{t.twoFree}</span>
            </h2>
            <p className="mt-1 text-figure font-bold tabular-nums">
              S$390<span className="text-base font-medium text-sub">{t.perYear}</span>
            </p>
            <ul className="my-4 flex-1 space-y-2 text-secondary">
              {t.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check size={18} className="shrink-0 text-pine" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <button type="submit" className="btn btn-primary w-full">
              {t.chooseAnnual}
            </button>
          </form>
          <p className="text-secondary text-sub sm:col-span-2">{t.footnote}</p>
        </div>
      )}
    </AppPage>
  );
}
