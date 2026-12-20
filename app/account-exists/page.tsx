import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AccountExistsScreen } from "./account-exists-screen";

export const metadata: Metadata = pageMeta({
  title: "You already have an account",
  description: "Sign in with the email address you used first.",
  path: "/account-exists",
  noindex: true,
});

/**
 * Shown only after a sign-up whose Gmail address is another form (dots or a +tag) of an existing
 * account's (Phase 9, /auth/confirm). The new, empty account has already been removed. Never shown
 * on the sign-in screen.
 */
export default function AccountExistsPage() {
  return <AccountExistsScreen />;
}
