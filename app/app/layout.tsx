import { LogOut, Sparkles } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app/app-shell";
import { BillingBanner } from "@/components/dashboard/billing-banner";
import { SiteFooter } from "@/components/ui/site-footer";
import { requireProfile } from "@/lib/db/auth";
import { FREE_JOB_LIMIT, hasPaidAccess } from "@/lib/pipeline";
import { requestNowMs } from "@/lib/request-time";

export default async function ContractorLayout({ children }: LayoutProps<"/app">) {
  const nowMs = await requestNowMs();
  // Checked here, before the page's loading boundary starts streaming, so signed-out users get a
  // real HTTP redirect instead of a skeleton then a client redirect. No setup wall (Phase 2).
  const profile = await requireProfile();
  const paid = hasPaidAccess(profile, new Date(nowMs));
  const freeLeft = Math.max(0, FREE_JOB_LIMIT - profile.free_jobs_used);

  return (
    <AppShell
      banner={<BillingBanner profile={profile} nowMs={nowMs} />}
      sidebarFooter={
        <>
          {!paid && (
            <Link href="/app/upgrade" className="mx-1 mb-2 rounded-md border border-line bg-paper p-3 text-sm hover:border-ink/30">
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                <Sparkles size={16} aria-hidden className="text-accent-strong" /> {freeLeft} of {FREE_JOB_LIMIT} free jobs left
              </span>
              <span className="mt-0.5 block text-ink-soft">Upgrade for unlimited quotes</span>
            </Link>
          )}
          <form action="/auth/signout" method="post">
            <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink">
              <LogOut size={18} aria-hidden /> Sign out
            </button>
          </form>
        </>
      }
    >
      {children}
      <SiteFooter showEmail />
    </AppShell>
  );
}
