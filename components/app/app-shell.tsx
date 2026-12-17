"use client";

import { Banknote, ChevronLeft, House, LifeBuoy, ListChecks, Settings, UserPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mark } from "@/components/brand/mark";
import { LanguageChip, LanguageSwitch } from "@/components/i18n/language-picker";
import { useT } from "@/components/i18n/provider";
import { Logo } from "@/components/ui/logo";
import { RoundIconButton } from "@/components/ui/round-icon-button";
import { RouteLink, useRoutes, type AppView } from "./routes";
import { TabBar, type TabId } from "./tab-bar";

/** Which screen a path belongs to. Upgrade lives under Settings. */
export function navForPath(pathname: string): AppView {
  if (pathname.startsWith("/app/new")) return "new";
  if (pathname.startsWith("/app/quotes")) return "quotes";
  if (pathname.startsWith("/app/money")) return "money";
  if (pathname.startsWith("/app/settings") || pathname.startsWith("/app/upgrade")) return "settings";
  return "home";
}

/** The phone tab for a screen: Quotes is reached from Home, Settings from the round button. */
export function tabForView(view: AppView): TabId | null {
  if (view === "home" || view === "quotes") return "home";
  if (view === "new" || view === "money") return view;
  return null;
}

const SIDE_NAV: { id: AppView; icon: LucideIcon }[] = [
  { id: "home", icon: House },
  { id: "quotes", icon: ListChecks },
  { id: "money", icon: Banknote },
  { id: "settings", icon: Settings },
];

/**
 * The contractor app frame. Desktop (lg): mist sidebar with nav and the free-jobs meter. Phones: a slim
 * header (logo, business name, settings) and the Home / New / Money tab bar. The new-quote flow is
 * full screen on phones: no header, no tab bar (it has its own bottom bar).
 * The /try demo passes `demo` and wraps the shell in a RoutesProvider so tabs switch views in place.
 */
export function AppShell({
  children,
  banner,
  businessName,
  sidebarMeter,
  sidebarFooter,
  demo,
}: {
  children: React.ReactNode;
  /** Full-width notice above the content (billing problems, the demo strip). */
  banner?: React.ReactNode;
  businessName: string;
  /** Free-jobs meter in the sidebar. */
  sidebarMeter?: React.ReactNode;
  /** Bottom of the sidebar (sign out). */
  sidebarFooter?: React.ReactNode;
  demo?: { view: AppView; signupHref: string };
}) {
  const pathname = usePathname();
  const routes = useRoutes();
  const t = useT();
  const active = demo ? demo.view : navForPath(pathname);
  const immersive = active === "new";
  const nav = demo ? SIDE_NAV.filter((n) => n.id !== "settings") : SIDE_NAV;

  const target = (view: AppView) => ({ href: routes.href(view), onSelect: routes.go ? () => routes.go!(view) : undefined });

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="no-print hidden bg-mist lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[236px] lg:shrink-0 lg:flex-col lg:gap-[26px] lg:px-4 lg:py-[22px]">
        <div className="px-1.5">
          <Logo href={routes.go ? null : "/app"} size="sm" />
        </div>
        <nav className="flex flex-col gap-1" aria-label={t.nav.main}>
          {nav.map(({ id, icon: Icon }) => {
            const label = id === "new" ? t.nav.newQuote : t.nav[id];
            const on = active === id;
            return (
              <RouteLink
                key={id}
                to={id}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-base transition-colors ${
                  on ? "bg-tint font-bold text-pine" : "font-medium text-ink hover:bg-surface/70"
                }`}
              >
                <Icon size={20} aria-hidden />
                {label}
              </RouteLink>
            );
          })}
          {demo && (
            <a href={demo.signupHref} className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-base font-medium text-ink hover:bg-surface/70">
              <UserPlus size={20} aria-hidden /> {t.nav.signUpFree}
            </a>
          )}
        </nav>
        <LanguageSwitch className="mx-1" />
        {sidebarMeter}
        <div className="mt-auto flex flex-col gap-1">
          <Link href="/support" className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-secondary font-medium text-sub hover:bg-surface/70 hover:text-ink">
            <LifeBuoy size={18} aria-hidden /> {t.nav.help}
          </Link>
          {sidebarFooter}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {banner}
        {!immersive && (
          <header className="no-print flex h-16 items-center gap-3 px-5 lg:hidden">
            <RouteLink to="home" className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5" aria-label={t.nav.homeAria(businessName || "SlotLock SG")}>
              <Mark size={30} />
              <span className="truncate text-base font-bold">{businessName || "SlotLock SG"}</span>
            </RouteLink>
            <LanguageChip />
            {!demo && <RoundIconButton label={t.nav.settings} icon={Settings} href="/app/settings" size={40} />}
          </header>
        )}
        <div className={`flex-1 ${immersive ? "" : "pb-[calc(6.5rem+env(safe-area-inset-bottom))]"} lg:pb-0`}>{children}</div>
      </div>

      {!immersive && <TabBar active={tabForView(active)} targets={{ home: target("home"), new: target("new"), money: target("money") }} />}
    </div>
  );
}

/** Standard page width and padding inside the shell: 20px sides on phones. */
export function AppPage({ children, wide = false, className = "" }: { children: React.ReactNode; wide?: boolean; className?: string }) {
  return <main className={`mx-auto w-full px-5 pt-2 pb-8 lg:px-10 lg:pt-8 lg:pb-12 ${wide ? "max-w-[1180px]" : "max-w-3xl"} ${className}`}>{children}</main>;
}

/** Screen title (28/700), optional back button on phones, subtitle and a right-hand action. */
export function PageHeader({
  title,
  subtitle,
  action,
  back,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  /** Shows a round back button above the title on phones. */
  back?: AppView;
}) {
  const t = useT();
  return (
    <div className="mb-6 flex flex-col gap-4">
      {back && (
        <RouteLink to={back} aria-label={t.common.back} className="flex size-11 items-center justify-center rounded-full bg-mist text-ink hover:bg-tint lg:hidden">
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden />
        </RouteLink>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-secondary text-sub">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}
