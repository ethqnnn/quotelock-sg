import { LogOut } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { FreeJobsMeter } from "@/components/app/free-jobs-meter";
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
      businessName={profile.company_name ?? ""}
      banner={<BillingBanner profile={profile} nowMs={nowMs} />}
      sidebarMeter={paid ? undefined : <FreeJobsMeter left={freeLeft} />}
      sidebarFooter={
        <form action="/auth/signout" method="post">
          <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-secondary font-medium text-sub hover:bg-surface/70 hover:text-ink">
            <LogOut size={18} aria-hidden /> Sign out
          </button>
        </form>
      }
    >
      {children}
      <div className="hidden lg:block">
        <SiteFooter showEmail />
      </div>
    </AppShell>
  );
}
