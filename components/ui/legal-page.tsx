import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { Logo } from "./logo";
import { SiteFooter } from "./site-footer";

export { PRIVACY_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";
export const LEGAL_UPDATED = "15 December 2026";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-2">
        <Logo />
        <Link href="/login" className="btn btn-ghost">
          Sign in
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16">
        <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <strong>Template notice:</strong> this document is a plain-English starting template. It has not been reviewed by a lawyer.
          The operator of {BRAND_NAME} should have it reviewed by a Singapore-qualified lawyer before relying on it.
        </p>
        <article className="space-y-4 leading-relaxed text-slate-800 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-slate-500">Last updated: {LEGAL_UPDATED}</p>
          {children}
        </article>
      </main>
      <SiteFooter showEmail />
    </>
  );
}
