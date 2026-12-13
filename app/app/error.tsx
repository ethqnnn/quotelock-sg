"use client";

import { TriangleAlert } from "lucide-react";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mt-4 text-center" role="alert">
      <TriangleAlert className="mx-auto text-amber-600" size={32} aria-hidden />
      <h1 className="mt-2 text-lg font-semibold">Something went wrong loading your jobs</h1>
      <p className="mt-1 text-sm text-slate-600">Your data is safe. Check your connection and try again.</p>
      <button type="button" className="btn btn-primary mt-4 w-full" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
