"use client";

import { SearchX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { DeviceI18n } from "@/components/i18n/demo-i18n";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useT } from "@/components/i18n/provider";
import { Logo } from "./logo";

/** Not-found and the error page: logo, a short title, one line, one pine button. Device language. */
export function StatusScreen({ kind, onRetry }: { kind: "notFound" | "error"; onRetry?: () => void }) {
  return (
    <DeviceI18n>
      <Body kind={kind} onRetry={onRetry} />
    </DeviceI18n>
  );
}

function Body({ kind, onRetry }: { kind: "notFound" | "error"; onRetry?: () => void }) {
  const e = useT().errors;
  const notFound = kind === "notFound";
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-4 pb-8" role={notFound ? undefined : "alert"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <LanguageSwitch layout="row" size="sm" />
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <span className={`flex size-12 items-center justify-center rounded-full ${notFound ? "bg-tint text-pine" : "bg-held-light text-amber-ink"}`} aria-hidden>
          {notFound ? <SearchX size={24} /> : <TriangleAlert size={24} />}
        </span>
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{notFound ? e.notFoundTitle : e.errorTitle}</h1>
        <p className="text-base text-sub">{notFound ? e.notFoundSub : e.errorSub}</p>
      </div>
      {notFound ? (
        <Link href="/" className="btn btn-primary w-full">
          {e.home}
        </Link>
      ) : (
        <button type="button" onClick={onRetry} className="btn btn-primary w-full">
          {e.tryAgain}
        </button>
      )}
      <Link href="/support" className="inline-flex min-h-11 items-center self-start text-base font-bold text-pine underline-offset-2 hover:underline">
        {e.help}
      </Link>
    </main>
  );
}
