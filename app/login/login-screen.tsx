"use client";

import Link from "next/link";
import { DeviceI18n } from "@/components/i18n/demo-i18n";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useI18n } from "@/components/i18n/provider";
import { Logo } from "@/components/ui/logo";
import type { LoginState } from "./actions";
import { LoginForm } from "./login-form";

interface Props {
  next: string;
  prospect: string;
  referral: string;
  expired: boolean;
  deleted: boolean;
  /** Dev page only: start on the "Check your email" screen without sending anything. */
  initial?: LoginState;
}

/** The sign-in page, in the language picked on this phone (Terms, Privacy and Help stay English). */
export function LoginScreen(props: Props) {
  return (
    <DeviceI18n>
      <LoginBody {...props} />
    </DeviceI18n>
  );
}

function LoginBody({ next, prospect, referral, expired, deleted, initial }: Props) {
  const { lang, t } = useI18n();
  const l = t.login;
  const link = "font-bold text-pine underline-offset-2 hover:underline";
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <LanguageSwitch layout="row" size="sm" />
      </div>
      <div className="mt-4 flex flex-col gap-1.5">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{l.title}</h1>
        <p className="text-base text-sub">{l.sub}</p>
      </div>
      {deleted && (
        <p className="text-base font-bold text-pine" role="status">
          {l.deleted}
        </p>
      )}
      {expired && (
        <p className="text-base font-bold text-red" role="alert">
          {l.expired}
        </p>
      )}
      <LoginForm next={next} prospect={prospect} referral={referral} initial={initial} />
      <div className="flex flex-col gap-1 border-t border-line pt-4 text-secondary text-sub">
        <p>
          {l.agree}{" "}
          <Link href="/terms" className={link}>
            {l.terms}
          </Link>{" "}
          {l.and}{" "}
          <Link href="/privacy" className={link}>
            {l.privacy}
          </Link>
          {l.agreeEnd}
        </p>
        <p>
          {l.notArriving}{" "}
          <Link href="/support" className={link}>
            {l.getHelp}
          </Link>
        </p>
        {lang !== "en" && <p className="text-small">{l.englishNote}</p>}
      </div>
    </main>
  );
}
