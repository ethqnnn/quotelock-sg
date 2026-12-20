"use client";

import Link from "next/link";
import { DeviceI18n } from "@/components/i18n/demo-i18n";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useI18n } from "@/components/i18n/provider";
import { Logo } from "@/components/ui/logo";
import { SUPPORT_EMAIL } from "@/lib/brand";
import { LANG_NAME, LANG_TAG, LANGS } from "@/lib/i18n/langs";
import { bigBoard, payLine } from "@/lib/landing";
import { BoardCell } from "./board-cell";
import { HeroDemo } from "./hero-demo";
import { SignupLink } from "./signup-link";

/**
 * The landing page (docs/design-reference/landing.dc.html), in the language picked on this phone,
 * with the same switch and storage as the sign-in page. Terms, Privacy and Help stay English.
 */
export function LandingScreen() {
  return (
    <DeviceI18n>
      <LandingBody />
    </DeviceI18n>
  );
}

const WRAP = "mx-auto box-border w-full max-w-[1120px] px-5 min-[900px]:px-10";
const SECTION = "border-t border-line py-14 min-[900px]:py-[88px]";
const H2 = "m-0 max-w-[24ch] text-[27px] leading-[1.15] font-bold tracking-[-0.02em] min-[900px]:text-4xl";
const LEAD = "m-0 max-w-[54ch] text-lg leading-[1.55] text-sub";
const CTA = "min-h-14 w-full rounded-primary py-2.5 text-lg leading-snug min-[900px]:w-auto min-[900px]:px-[26px]";

function Ctas() {
  const { t } = useI18n();
  const l = t.landing;
  return (
    <>
      <div className="flex flex-col gap-2.5 min-[900px]:flex-row min-[900px]:items-center">
        <SignupLink className={`btn btn-primary ${CTA}`}>{l.cta1}</SignupLink>
        <Link href="/try" className={`btn btn-tonal ${CTA}`}>
          {l.cta2}
        </Link>
      </div>
      <span className="text-secondary text-sub">{l.ctaNote}</span>
    </>
  );
}

/** Exported for tests: the page in a given language without the device storage. */
export function LandingBody() {
  const { lang, t } = useI18n();
  const l = t.landing;
  const board = bigBoard(lang);
  const words = { locked: t.board.lockedWord, held: t.board.heldWord, claim: l.cClaim, open: t.board.openSlot };
  const tamil = lang === "ta";

  const rows = [
    [l.r1b, l.r1a],
    [l.r2b, l.r2a(t.home.needsYou)],
    [l.r3b, l.r3a],
    [l.r4b, l.r4a],
  ];
  const steps = [
    [l.st1, l.sp1],
    [l.st2, l.sp2],
    [l.st3, l.sp3(t.item.lockSlot)],
  ];
  const prices = [
    [l.p1n, l.p1v, l.p1s],
    [l.p2n, l.p2v, l.p2s],
    [l.p3n, l.p3v, l.p3s],
  ];
  const faqs = [
    [l.q1, l.a1],
    [l.q2, l.a2],
    [l.q3, l.a3(t.item.lockSlot, t.item.notReceived)],
    [l.q4, l.a4],
  ];

  return (
    <div lang={LANG_TAG[lang]} className="min-h-screen bg-surface text-ink">
      <header className="border-b border-line">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-3 py-3.5`}>
          <Logo />
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
            <LanguageSwitch layout="row" size="sm" />
            <Link href="/login" className="text-base font-bold text-pine no-underline hover:text-pine-deep">
              {l.signIn}
            </Link>
            <SignupLink className="btn btn-tonal hidden min-h-11 px-4 text-base min-[900px]:inline-flex">{l.startFree}</SignupLink>
          </div>
        </div>
      </header>

      <main>
        <div className={WRAP}>
          <section className="grid grid-cols-1 gap-10 pt-8 pb-14 min-[900px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] min-[900px]:items-center min-[900px]:gap-16 min-[900px]:pt-14 min-[900px]:pb-24">
            <div className="flex flex-col gap-[22px]">
              <h1
                className={`m-0 font-bold tracking-[-0.03em] ${
                  tamil
                    ? "max-w-[22ch] text-[29px] leading-[1.25] min-[900px]:text-[42px]"
                    : "max-w-[17ch] text-4xl leading-[1.1] min-[900px]:text-[54px]"
                }`}
              >
                {l.h1}
              </h1>
              <p className={LEAD}>{l.sub}</p>
              <Ctas />
            </div>
            <HeroDemo />
          </section>

          <section className={SECTION}>
            <h2 className={H2}>{l.cmpH}</h2>
            <div className="mt-8">
              <div className="hidden border-b border-line pb-3.5 min-[900px]:grid min-[900px]:grid-cols-[1fr_1.3fr] min-[900px]:gap-12">
                <span className="text-secondary font-bold text-sub">{l.colWithout}</span>
                <span className="text-secondary font-bold text-pine">{l.colWith}</span>
              </div>
              {rows.map(([before, after]) => (
                <div key={before} className="grid grid-cols-1 gap-1.5 border-b border-line py-5 min-[900px]:grid-cols-[1fr_1.3fr] min-[900px]:gap-12 min-[900px]:py-[22px]">
                  <p className="m-0 text-body leading-normal text-sub">
                    <span className="mb-0.5 block text-small font-bold min-[900px]:hidden">{l.colWithout}</span>
                    {before}
                  </p>
                  <p className="m-0 text-lg leading-normal font-medium">
                    <span className="mb-0.5 block text-small font-bold text-pine min-[900px]:hidden">{l.colWith}</span>
                    {after}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className={SECTION}>
            <div className="grid grid-cols-1 gap-9 min-[900px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] min-[900px]:items-start min-[900px]:gap-16">
              <div className="flex flex-col gap-7">
                <h2 className={H2}>{l.howH}</h2>
                <ol className="m-0 flex list-none flex-col gap-[22px] p-0">
                  {steps.map(([title, text], i) => (
                    <li key={title} className="flex gap-4">
                      <span aria-hidden="true" className="flex size-[34px] flex-none items-center justify-center rounded-full bg-tint text-body font-bold text-pine">
                        {i + 1}
                      </span>
                      <span className="flex flex-col gap-1">
                        <span className="text-section leading-[1.3] font-bold">{title}</span>
                        <span className="text-body leading-normal text-sub">{text}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="flex min-w-0 flex-col gap-3.5">
                <div className="relative overflow-x-auto">
                  <div className="flex min-w-[470px] flex-col gap-1.5">
                    <div className="grid grid-cols-[92px_repeat(5,minmax(0,1fr))] gap-1.5">
                      <span />
                      {board.days.map((d) => (
                        <span key={d.num} className="flex items-baseline gap-[5px] px-0.5">
                          <span className="text-secondary font-bold">{d.day}</span>
                          <span className="text-caption text-sub">{d.num}</span>
                        </span>
                      ))}
                    </div>
                    {board.rows.map((r) => (
                      <div key={r.range} className="grid grid-cols-[92px_repeat(5,minmax(0,1fr))] gap-1.5">
                        <span className="flex flex-col justify-center">
                          <span className="text-small font-bold">{r.name}</span>
                          <span className="text-xs text-sub">{r.range}</span>
                        </span>
                        {r.cells.map((c, i) => (
                          <BoardCell key={i} cell={c} words={words} big />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-[18px] gap-y-2 text-small text-sub">
                  <span className="flex items-center gap-1.5">
                    <span className="size-3.5 rounded bg-lock" />
                    {t.board.locked}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-3.5 rounded bg-held" />
                    {t.board.held}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-3.5 rounded bg-mist ring-1 ring-line ring-inset" />
                    {t.board.open}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="bg-mist py-[72px]">
          <div className={`${WRAP} grid grid-cols-1 gap-7 min-[900px]:grid-cols-2 min-[900px]:gap-16`}>
            <div className="flex flex-col gap-4">
              <h2 className={H2}>{l.moneyH}</h2>
              <p className={`${LEAD} text-ink`}>{l.moneyP}</p>
            </div>
            <ul className="m-0 flex list-none flex-col p-0">
              {[l.f1, l.f2, l.f3].map((f) => (
                <li key={f} className="flex gap-3 border-b border-line py-4 text-body leading-normal">
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-pine">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className={WRAP}>
          <section className="py-14 min-[900px]:py-[88px]">
            <div className="grid grid-cols-1 gap-7 min-[900px]:grid-cols-2 min-[900px]:gap-16">
              <div className="flex flex-col gap-4">
                <h2 className={H2}>{l.langH}</h2>
                <p className={LEAD}>{l.langP}</p>
              </div>
              <ul className="m-0 flex list-none flex-col p-0">
                {LANGS.map((code) => (
                  <li key={code} lang={LANG_TAG[code]} className="flex flex-col gap-[3px] border-b border-line py-3.5">
                    <span className="text-small text-sub">{LANG_NAME[code]}</span>
                    <span className="text-lg leading-[1.45] font-medium">{payLine(code)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className={SECTION}>
            <h2 className={H2}>{l.priceH}</h2>
            <div className="mt-7 grid grid-cols-1 min-[900px]:grid-cols-3">
              {prices.map(([name, value, small], i) => (
                <div
                  key={name}
                  className={`flex flex-col gap-1 border-b border-line py-5 min-[900px]:border-b-0 min-[900px]:py-2 ${
                    i < 2 ? "min-[900px]:border-r min-[900px]:pr-8" : ""
                  } ${i > 0 ? "min-[900px]:pl-8" : ""}`}
                >
                  <span className="text-base text-sub">{name}</span>
                  <span className="text-[34px] leading-[1.15] font-bold tracking-[-0.03em] tabular-nums">{value}</span>
                  <span className="text-base leading-normal text-sub">{small}</span>
                </div>
              ))}
            </div>
            <p className="mt-7 mb-0 rounded-btn bg-mist px-4 py-3.5 text-body leading-normal">{l.founder}</p>
          </section>

          <section className={SECTION}>
            <h2 className={H2}>{l.faqH}</h2>
            <dl className="mt-6 mb-0 max-w-[760px]">
              {faqs.map(([q, a]) => (
                <div key={q} className="border-b border-line py-5">
                  <dt className="text-section leading-[1.35] font-bold">{q}</dt>
                  <dd className="mx-0 mt-1.5 mb-0 text-body leading-[1.55] text-sub">{a}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={`${SECTION} pb-[72px] min-[900px]:pb-[72px]`}>
            <div className="flex max-w-[720px] flex-col gap-[22px]">
              <h2 className={H2}>{l.endH}</h2>
              <Ctas />
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-line pt-7 pb-10">
        <div className={`${WRAP} flex flex-col gap-4 min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between`}>
          <Logo href={null} />
          <div className="flex flex-col gap-2 min-[900px]:items-end">
            <nav className="flex flex-wrap gap-x-[22px] gap-y-2 text-secondary">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-sub no-underline hover:text-pine">
                {SUPPORT_EMAIL}
              </a>
              <Link href="/support" className="text-sub no-underline hover:text-pine">
                {l.help}
              </Link>
              <Link href="/terms" className="text-sub no-underline hover:text-pine">
                {l.terms}
              </Link>
              <Link href="/privacy" className="text-sub no-underline hover:text-pine">
                {l.privacy}
              </Link>
            </nav>
            {lang !== "en" && <p className="m-0 text-small text-sub">{t.login.englishNote}</p>}
          </div>
        </div>
      </footer>
    </div>
  );
}
