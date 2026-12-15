import { FlaskConical } from "lucide-react";

/** Persistent banner on every demo page. The signup link carries the prospect id, if any. */
export function DemoBanner({ prospectId, sticky = true }: { prospectId: string | null; sticky?: boolean }) {
  const href = prospectId ? `/login?p=${encodeURIComponent(prospectId)}` : "/login";
  return (
    <div className={`no-print ${sticky ? "sticky top-0 z-20" : ""} border-b border-amber-300 bg-amber-100`}>
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-950">
          <FlaskConical size={18} aria-hidden className="shrink-0" />
          Demo mode. Create a free account to send real quotes.
        </p>
        <a href={href} className="btn btn-primary min-h-11 px-3 text-sm">
          Create free account
        </a>
      </div>
    </div>
  );
}

export function DemoSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading demo">
      <div className="h-24 animate-pulse rounded-card bg-ink/[0.07]" />
      <div className="h-96 animate-pulse rounded-card bg-ink/[0.07]" />
    </div>
  );
}
