import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { getSessionUser } from "@/lib/db/auth";
import { isUuid } from "@/lib/prospects";
import { isReferralCode } from "@/lib/referral";
import { LoginForm } from "./login-form";

export const metadata: Metadata = pageMeta({
  title: "Sign in",
  description: "Sign in or create your SlotLock SG account with just your email. No password. 10 jobs free, no card needed.",
  path: "/login",
});

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/app";
  const prospect = typeof sp.p === "string" && isUuid(sp.p) ? sp.p : "";
  const ref = typeof sp.ref === "string" && isReferralCode(sp.ref) ? sp.ref : "";
  const error = typeof sp.error === "string" ? sp.error : "";
  const deleted = sp.deleted === "1";

  if (await getSessionUser()) redirect(next);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Logo />
      <h1 className="mt-8 text-2xl font-bold">Sign in to SlotLock SG</h1>
      <p className="mt-1 mb-6 text-slate-600">10 free jobs. No credit card needed.</p>
      {deleted && (
        <p className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">
          Your account and all its data have been deleted.
        </p>
      )}
      {error && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
          That sign-in link has expired or was already used. Please request a new one.
        </p>
      )}
      <LoginForm next={next} prospect={prospect} referral={ref} />
      <p className="mt-4 text-center text-sm text-slate-500">
        By continuing you agree to our{" "}
        <Link href="/terms" className="underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-2 text-center text-sm text-slate-500">
        Sign-in link not arriving?{" "}
        <Link href="/support" className="underline">
          Get help
        </Link>
      </p>
    </main>
  );
}
