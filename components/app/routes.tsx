"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext } from "react";
import { slotKey, type Slot } from "@/lib/slots";

export type AppView = "home" | "quotes" | "new" | "money" | "settings";

/**
 * Where each app screen lives. The real app uses URLs; the /try demo switches views in place and
 * passes `go`. Screens link through RouteLink / useNavigate so they work in both.
 */
export interface AppRoutes {
  href: (view: AppView, opts?: { slot?: Slot | null }) => string;
  go?: (view: AppView, opts?: { slot?: Slot | null }) => void;
}

const PATHS: Record<AppView, string> = {
  home: "/app",
  quotes: "/app/quotes",
  new: "/app/new",
  money: "/app/money",
  settings: "/app/settings",
};

export const APP_ROUTES: AppRoutes = {
  href: (view, opts) => (view === "new" && opts?.slot ? `${PATHS.new}?slot=${slotKey(opts.slot)}` : PATHS[view]),
};

const RoutesContext = createContext<AppRoutes>(APP_ROUTES);

export function RoutesProvider({ routes, children }: { routes: AppRoutes; children: React.ReactNode }) {
  return <RoutesContext.Provider value={routes}>{children}</RoutesContext.Provider>;
}

export function useRoutes(): AppRoutes {
  return useContext(RoutesContext);
}

export function useNavigate(): (view: AppView, opts?: { slot?: Slot | null }) => void {
  const routes = useRoutes();
  const router = useRouter();
  return (view, opts) => {
    if (routes.go) routes.go(view, opts);
    else router.push(routes.href(view, opts));
  };
}

/** A link to an app screen. In the demo, a click switches the view instead of loading a page. */
export function RouteLink({
  to,
  slot,
  className,
  children,
  ...rest
}: { to: AppView; slot?: Slot | null; className?: string; children: React.ReactNode } & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  const routes = useRoutes();
  const href = routes.href(to, { slot });
  if (routes.go) {
    return (
      <a
        href={href}
        className={className}
        onClick={(e) => {
          e.preventDefault();
          routes.go!(to, { slot });
        }}
        {...rest}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  );
}
