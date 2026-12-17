import { TriangleAlert } from "lucide-react";
import { graceDaysLeft } from "@/lib/billing";
import type { Profile } from "@/lib/types";

/** Shown on every contractor page while a subscription payment is failing. */
export function BillingBanner({ profile, nowMs }: { profile: Pick<Profile, "subscription_status" | "past_due_since">; nowMs: number }) {
  if (profile.subscription_status !== "past_due") return null;
  const days = graceDaysLeft(profile.past_due_since, new Date(nowMs));
  return (
    <div className="border-b border-line bg-red-tint" role="alert">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex gap-2 text-secondary text-ink">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          {days > 0
            ? `Your last subscription payment failed. Update your card within ${days} day${days === 1 ? "" : "s"} to keep sending quotes.`
            : "Your subscription payment is overdue, so new quotes are paused. Existing jobs and customer pages still work."}
        </p>
        <form action="/api/billing/portal" method="post">
          <button type="submit" className="btn btn-primary w-full whitespace-nowrap sm:w-auto">
            Update card
          </button>
        </form>
      </div>
    </div>
  );
}
