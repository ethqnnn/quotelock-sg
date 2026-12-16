"use client";

import { Banknote, House, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";

export type TabId = "home" | "new" | "money";

export interface TabTarget {
  href: string;
  /** In the demo, tabs switch views in place instead of navigating. */
  onSelect?: () => void;
}

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: House },
  { id: "new", label: "New", icon: Plus },
  { id: "money", label: "Money", icon: Banknote },
];

/** Phone tab bar: Home, New (pine 44×30 rounded square), Money. Active tab: pine icon, bold label. */
export function TabBar({ active, targets }: { active: TabId | null; targets: Record<TabId, TabTarget> }) {
  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-surface pt-1 pb-[max(env(safe-area-inset-bottom),20px)] lg:hidden"
    >
      {TABS.map(({ id, label, icon: Icon }) => {
        const on = active === id;
        const t = targets[id];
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
        if (t.onSelect) {
          return (
            <button key={id} type="button" className={cls} onClick={t.onSelect} {...aria}>
              {body}
            </button>
          );
        }
        return (
          <Link key={id} href={t.href} className={cls} {...aria}>
            {body}
          </Link>
        );
      })}
    </nav>
  );
}
