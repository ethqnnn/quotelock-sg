"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { AppPage } from "@/components/app/app-shell";
import { buttonClass } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppPage>
      <div className="flex max-w-md flex-col gap-3 pt-6" role="alert">
        <h1 className="text-title font-bold">That did not load</h1>
        <p className="text-sub">Your quotes and payments are safe. Check your connection, then try again.</p>
        <button type="button" className={buttonClass("primary", "mt-2 w-full")} onClick={reset}>
          <RotateCcw size={18} aria-hidden /> Try again
        </button>
        <Link href="/support" className={buttonClass("ghost", "w-full")}>
          Still stuck? Get help
        </Link>
      </div>
    </AppPage>
  );
}
