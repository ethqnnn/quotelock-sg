"use client";

import { useT } from "@/components/i18n/provider";

/**
 * The slim one-line strip on every demo page (replaces the old yellow banner). The signup link
 * carries the prospect id, if any.
 */
export function DemoBanner({ prospectId }: { prospectId: string | null; sticky?: boolean }) {
  const t = useT();
  const href = prospectId ? `/login?p=${encodeURIComponent(prospectId)}` : "/login";
  return (
    <div className="no-print border-b border-line bg-mist">
      <div className="flex min-h-11 items-center justify-between gap-3 px-5 py-1.5 text-small sm:text-secondary">
        <p className="min-w-0">
          <strong className="font-bold">{t.demo.label}</strong> <span className="text-sub">{t.demo.nothingSent}</span>
        </p>
        <a href={href} className="inline-flex min-h-11 shrink-0 items-center font-bold text-pine underline-offset-2 hover:underline">
          {t.nav.signUpFree}
        </a>
      </div>
    </div>
  );
}

export function DemoSkeleton() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label={t.demo.loading}>
      <div className="h-14 w-44 animate-pulse rounded-btn bg-mist" />
      <div className="h-72 animate-pulse rounded-panel bg-mist" />
    </div>
  );
}
