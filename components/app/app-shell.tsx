"use client";

import { Banknote, LifeBuoy, ListChecks, Plus, Settings, UserPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";

export type NavId = "quotes" | "new" | "money" | "settings" | "signup";

interface NavItem {
  id: NavId;
  label: string;
  href: string;
  icon: LucideIcon;
}

const APP_ITEMS: NavItem[] = [
  { id: "quotes", label: "Quotes", href: "/app", icon: ListChecks },
  { id: "new", label: "New", href: "/app/new", icon: Plus },
  { id: "money", label: "Money", href: "/app/money", icon: Banknote },
  { id: "settings", label: "Settings", href: "/app/settings", icon: Settings },
];

/** Which tab a path belongs to. Upgrade lives under Settings. */
export function navForPath(pathname: string): NavId {
  if (pathname.startsWith("/app/new")) return "new";
  if (pathname.startsWith("/app/money")) return "money";
  if (pathname.startsWith("/app/settings") || pathname.startsWith("/app/upgrade")) return "settings";
  return "quotes";
}

/**
 * The contractor app frame: sidebar on desktop (lg and up), top bar plus a bottom tab bar on phones.
 * The demo uses the same frame with in-page tabs (`onSelect`) and a Sign up tab instead of Settings.
 */
export function AppShell({
  children,
  banner,
  sidebarFooter,
  demo,
}: {
  children: React.ReactNode;
  /** Full-width notice above the content (billing problems, demo mode). */
  banner?: React.ReactNode;
  /** Extra items at the bottom of the desktop sidebar (plan, sign out). */
  sidebarFooter?: React.ReactNode;
  demo?: { active: NavId; onSelect: (id: NavId) => void; signupHref: string };
}) {
  const pathname = usePathname();
  const items: NavItem[] = demo
    ? [...APP_ITEMS.slice(0, 3), { id: "signup", label: "Sign up", href: demo.signupHref, icon: UserPlus }]
    : APP_ITEMS;
  const active = demo ? demo.active : navForPath(pathname);
  const home = demo ? null : "/app";

  function item(it: NavItem, variant: "side" | "tab") {
    const isActive = active === it.id;
    const Icon = it.icon;
    const content =
      variant === "side" ? (
        <>
          <Icon size={20} aria-hidden className={isActive ? "text-accent-strong" : ""} />
          {it.label === "New" ? "New quote" : it.label}
        </>
      ) : it.id === "new" ? (
        <>
          <span className="flex h-9 w-9 items-center justify-center rounded-pill bg-accent text-ink shadow-card">
            <Icon size={22} strokeWidth={2.5} aria-hidden />
          </span>
          <span className="sr-only">New quote</span>
        </>
      ) : (
        <>
          <Icon size={22} aria-hidden strokeWidth={isActive ? 2.4 : 2} />
          <span className="text-[11px] leading-none">{it.label}</span>
        </>
      );
    const className =
      variant === "side"
        ? `flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-semibold transition-colors ${
            isActive ? "bg-accent-soft text-ink" : "text-ink-soft hover:bg-ink/5 hover:text-ink"
          }`
        : `flex min-h-14 flex-col items-center justify-center gap-1 font-semibold transition-colors ${
            isActive ? "text-ink" : "text-ink-soft hover:text-ink"
          }`;
    const aria = isActive ? ({ "aria-current": "page" } as const) : {};

    // In the demo, the three app tabs switch views in place; Sign up is a real link.
    if (demo && it.id !== "signup") {
      return (
        <button key={it.id} type="button" className={className} onClick={() => demo.onSelect(it.id)} {...aria}>
          {content}
        </button>
      );
    }
    return (
      <Link key={it.id} href={it.href} className={className} {...aria}>
        {content}
      </Link>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="no-print hidden border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:px-3 lg:py-5">
        <div className="px-3">
          <Logo href={home} />
        </div>
        <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
          {items.map((it) => item(it, "side"))}
        </nav>
        <div className="mt-auto flex flex-col gap-1">
          {sidebarFooter}
          <Link href="/support" className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink">
            <LifeBuoy size={18} aria-hidden /> Help and support
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {banner}
        <header className="no-print sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Logo href={home} />
            <Link href="/support" className="btn btn-ghost -mr-2 px-3" aria-label="Help and support">
              <LifeBuoy size={20} aria-hidden />
              <span className="text-sm">Help</span>
            </Link>
          </div>
        </header>
        {/* Bottom padding keeps content clear of the tab bar (64px + the phone's safe area). */}
        <div className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      </div>

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Main"
      >
        {items.map((it) => item(it, "tab"))}
      </nav>
    </div>
  );
}

/** Standard page width and padding inside the shell. */
export function AppPage({ children, wide = false, className = "" }: { children: React.ReactNode; wide?: boolean; className?: string }) {
  return <main className={`mx-auto w-full px-4 py-5 lg:px-8 lg:py-8 ${wide ? "max-w-5xl" : "max-w-3xl"} ${className}`}>{children}</main>;
}

/** Page title row: title, optional subtitle, optional action on the right. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-title font-extrabold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
