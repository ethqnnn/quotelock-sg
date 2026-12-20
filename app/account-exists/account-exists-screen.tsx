"use client";

import Link from "next/link";
import { DeviceI18n } from "@/components/i18n/demo-i18n";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useI18n } from "@/components/i18n/provider";
import { Logo } from "@/components/ui/logo";
import { SUPPORT_EMAIL } from "@/lib/brand";

export function AccountExistsScreen() {
  return (
    <DeviceI18n>
      <Body />
    </DeviceI18n>
  );
}

function Body() {
  const { t } = useI18n();
  const a = t.accountExists;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <LanguageSwitch layout="row" size="sm" />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{a.title}</h1>
        <p className="text-body">{a.body}</p>
      </div>
      <Link href="/login" className="btn btn-primary w-full">
        {a.signIn}
      </Link>
      <p className="border-t border-line pt-4 text-secondary text-sub">
        {a.help}{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-pine underline-offset-2 hover:underline">
          {SUPPORT_EMAIL}
        </a>
      </p>
    </main>
  );
}
