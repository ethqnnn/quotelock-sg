"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { AppPage } from "@/components/app/app-shell";
import { useT } from "@/components/i18n/provider";
import { buttonClass } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT().appError;
  return (
    <AppPage>
      <div className="flex max-w-md flex-col gap-3 pt-6" role="alert">
        <h1 className="text-title font-bold">{t.title}</h1>
        <p className="text-sub">{t.body}</p>
        <button type="button" className={buttonClass("primary", "mt-2 w-full")} onClick={reset}>
          <RotateCcw size={18} aria-hidden /> {t.retry}
        </button>
        <Link href="/support" className={buttonClass("ghost", "w-full")}>
          {t.help}
        </Link>
      </div>
    </AppPage>
  );
}
