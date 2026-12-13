import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export default function ContractorLayout({ children }: LayoutProps<"/app">) {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4">
          <Logo href="/app" />
          <nav className="flex items-center gap-1" aria-label="Account">
            <Link href="/app/settings" className="btn btn-ghost px-3" aria-label="Settings">
              <Settings size={20} aria-hidden />
              <span className="hidden sm:inline">Settings</span>
            </Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn btn-ghost px-3" aria-label="Sign out">
                <LogOut size={20} aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">{children}</main>
    </>
  );
}
