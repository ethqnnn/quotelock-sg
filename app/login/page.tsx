import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { getSessionUser } from "@/lib/db/auth";
import { isUuid } from "@/lib/prospects";
import { isReferralCode } from "@/lib/referral";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/app";
  const prospect = typeof sp.p === "string" && isUuid(sp.p) ? sp.p : "";
  const ref = typeof sp.ref === "string" && isReferralCode(sp.ref) ? sp.ref : "";
  const error = typeof sp.error === "string" ? sp.error : "";

  if (await getSessionUser()) redirect(next);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Logo />
      <h1 className="mt-8 text-2xl font-bold">Sign in to QuoteLock SG</h1>
      <p className="mt-1 mb-6 text-slate-600">10 free jobs. No credit card needed.</p>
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
    </main>
  );
}
