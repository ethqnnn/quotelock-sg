import { LifeBuoy, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { BillingBanner } from "@/components/dashboard/billing-banner";
import { Logo } from "@/components/ui/logo";
import { SiteFooter } from "@/components/ui/site-footer";
import { redirect } from "next/navigation";
import { getMyProfile, isOnboarded, requireUser } from "@/lib/db/auth";
import { requestNowMs } from "@/lib/request-time";

export default async function ContractorLayout({ children }: LayoutProps<"/app">) {
  const nowMs = await requestNowMs();
  // Checked here, before the page's loading boundary starts streaming, so signed-out or
  // not-yet-onboarded users get a real HTTP redirect instead of a skeleton then a client redirect.
  await requireUser();
  const profile = await getMyProfile();
  if (!profile || !isOnboarded(profile)) redirect("/onboarding");
  return (
    <>
      <BillingBanner profile={profile} nowMs={nowMs} />
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4">
          <Logo href="/app" />
          <nav className="flex items-center gap-1" aria-label="Account">
            <Link href="/support" className="btn btn-ghost px-3" aria-label="Help and support">
              <LifeBuoy size={20} aria-hidden />
              <span className="hidden sm:inline">Help</span>
            </Link>
            <Link href="/app/settings" className="btn btn-ghost px-3" aria-label="Settings">
              <Settings size={20} aria-hidden />
              <span className="hidden sm:inline">Settings</span>
            </Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn btn-ghost px-3" aria-label="Sign out">
                <LogOut size={20} aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">{children}</main>
      <SiteFooter showEmail />
    </>
  );
}
