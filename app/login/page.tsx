import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { getSessionUser } from "@/lib/db/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/app";
  const prospect = typeof sp.p === "string" ? sp.p : "";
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
      <LoginForm next={next} prospect={prospect} />
    </main>
  );
}
