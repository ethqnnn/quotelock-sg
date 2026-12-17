import { TriangleAlert } from "lucide-react";
import { graceDaysLeft } from "@/lib/billing";
import { dict, type Dict } from "@/lib/i18n";
import type { Profile } from "@/lib/types";

/** Shown on every contractor page while a subscription payment is failing. */
export function BillingBanner({
  profile,
  nowMs,
  t = dict("en"),
}: {
  profile: Pick<Profile, "subscription_status" | "past_due_since">;
  nowMs: number;
  t?: Dict;
}) {
  if (profile.subscription_status !== "past_due") return null;
  const days = graceDaysLeft(profile.past_due_since, new Date(nowMs));
  return (
    <div className="border-b border-line bg-red-tint" role="alert">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex gap-2 text-secondary text-ink">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          {days > 0 ? t.billingBanner.failed(days) : t.billingBanner.overdue}
        </p>
        <form action="/api/billing/portal" method="post">
          <button type="submit" className="btn btn-primary w-full whitespace-nowrap sm:w-auto">
            {t.billingBanner.updateCard}
          </button>
        </form>
      </div>
    </div>
  );
}
