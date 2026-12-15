import Link from "next/link";
import { BRAND_NAME, SUPPORT_EMAIL } from "@/lib/brand";

const linkClass = "inline-flex min-h-11 items-center px-2 hover:underline";

/** Footer for the landing page, legal pages, /support and the contractor app. */
export function SiteFooter({ showEmail = false }: { showEmail?: boolean }) {
  return (
    <footer className="mx-auto w-full max-w-3xl px-4 pb-6 text-center text-sm text-slate-500 print:hidden">
      <nav className="flex flex-wrap justify-center gap-x-2" aria-label="Footer">
        <Link href="/support" className={linkClass}>
          Support
        </Link>
        <Link href="/terms" className={linkClass}>
          Terms
        </Link>
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>
      </nav>
      {showEmail && (
        <p>
          {BRAND_NAME} ·{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:underline">
            {SUPPORT_EMAIL}
          </a>
        </p>
      )}
    </footer>
  );
}
