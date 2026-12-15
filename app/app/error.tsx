"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { AppPage } from "@/components/app/app-shell";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppPage>
      <div className="card mx-auto max-w-md text-center" role="alert">
        <TriangleAlert className="mx-auto text-wait" size={36} aria-hidden />
        <h1 className="mt-2 font-display text-title font-extrabold text-ink">That did not load</h1>
        <p className="mt-1 text-ink-soft">Your quotes and payments are safe. Check your connection, then try again.</p>
        <button type="button" className="btn btn-dark mt-4 w-full" onClick={reset}>
          <RotateCcw size={18} aria-hidden /> Try again
        </button>
        <Link href="/support" className="btn btn-ghost mt-2 w-full">
          Still stuck? Get help
        </Link>
      </div>
    </AppPage>
  );
}
