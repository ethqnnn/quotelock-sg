import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { Logo } from "./logo";
import { SiteFooter } from "./site-footer";

export { PRIVACY_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";
export const LEGAL_UPDATED = "15 December 2026";

/** Shared reading layout for Terms and Privacy (English only: legal text is not machine-translated). */
export const proseClass =
  "flex flex-col gap-4 text-body leading-relaxed text-ink [&_a]:font-bold [&_a]:text-pine [&_a]:underline-offset-2 hover:[&_a]:underline [&_h2]:mt-6 [&_h2]:text-section [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_strong]:font-bold [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-2">
        <Logo />
        <Link href="/login" className="btn btn-ghost">
          Sign in
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-4 pb-16">
        <article className={`${proseClass} max-w-[68ch]`}>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em]">{title}</h1>
            <p className="text-secondary text-sub">Last updated: {LEGAL_UPDATED}</p>
          </div>
          <section className="rounded-panel bg-mist px-4 py-[18px] text-base" aria-label="Template notice">
            <p>
              <strong>Template notice:</strong> this document is a plain-English starting template. It has not been reviewed by a
              lawyer. The operator of {BRAND_NAME} should have it reviewed by a Singapore-qualified lawyer before relying on it.
            </p>
          </section>
          {children}
        </article>
      </main>
      <SiteFooter showEmail />
    </>
  );
}
