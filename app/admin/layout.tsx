import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { requireAdmin } from "@/lib/db/admin";

/** Founder-only area. Non-admins get a 404 (see requireAdmin). */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4">
          <Logo href="/admin/prospects" />
          <nav className="flex items-center gap-1" aria-label="Admin">
            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">Admin</span>
            <Link href="/app" className="btn btn-ghost px-3">
              <LayoutDashboard size={20} aria-hidden />
              <span className="hidden sm:inline">My dashboard</span>
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-4">{children}</main>
    </>
  );
}
