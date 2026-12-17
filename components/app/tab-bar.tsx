"use client";

import { Banknote, House, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useT } from "@/components/i18n/provider";

export type TabId = "home" | "new" | "money";

export interface TabTarget {
  href: string;
  /** In the demo, tabs switch views in place instead of navigating. */
  onSelect?: () => void;
}

const TABS: { id: TabId; icon: LucideIcon }[] = [
  { id: "home", icon: House },
  { id: "new", icon: Plus },
  { id: "money", icon: Banknote },
];

/** Phone tab bar: Home, New (pine 44×30 rounded square), Money. Active tab: pine icon, bold label. */
export function TabBar({ active, targets }: { active: TabId | null; targets: Record<TabId, TabTarget> }) {
  const t = useT();
  const labels: Record<TabId, string> = { home: t.nav.home, new: t.nav.newTab, money: t.nav.money };
  return (
    <nav
      aria-label={t.nav.main}
      className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-surface pt-1 pb-[max(env(safe-area-inset-bottom),20px)] lg:hidden"
    >
      {TABS.map(({ id, icon: Icon }) => {
        const on = active === id;
        const label = labels[id];
        const target = targets[id];
        const cls = `flex h-14 flex-col items-center justify-center gap-1 text-caption ${on || id === "new" ? "font-bold text-pine" : "font-medium text-sub"}`;
        const body =
          id === "new" ? (
            <>
              <span className="flex h-[30px] w-11 items-center justify-center rounded-[10px] bg-pine">
                <Plus size={20} strokeWidth={2.6} className="text-white" aria-hidden />
              </span>
              {label}
            </>
          ) : (
            <>
              <Icon size={24} strokeWidth={2} aria-hidden />
              {label}
            </>
          );
        const aria = on ? ({ "aria-current": "page" } as const) : {};
        if (target.onSelect) {
          return (
            <button key={id} type="button" className={cls} onClick={target.onSelect} {...aria}>
              {body}
            </button>
          );
        }
        return (
          <Link key={id} href={target.href} className={cls} {...aria}>
            {body}
          </Link>
        );
      })}
    </nav>
  );
}
