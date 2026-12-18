import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/db/auth";
import { isUuid } from "@/lib/prospects";
import { isReferralCode } from "@/lib/referral";
import { safeNext } from "@/lib/safe-next";
import { LoginScreen } from "./login-screen";

export const metadata: Metadata = pageMeta({
  title: "Sign in",
  description: "Sign in or create your SlotLock SG account with just your email. No password. 10 jobs free, no card needed.",
  path: "/login",
});

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const prospect = typeof sp.p === "string" && isUuid(sp.p) ? sp.p : "";
  const ref = typeof sp.ref === "string" && isReferralCode(sp.ref) ? sp.ref : "";
  const error = typeof sp.error === "string" ? sp.error : "";
  const deleted = sp.deleted === "1";

  if (await getSessionUser()) redirect(next);

  return <LoginScreen next={next} prospect={prospect} referral={ref} expired={Boolean(error)} deleted={deleted} />;
}
