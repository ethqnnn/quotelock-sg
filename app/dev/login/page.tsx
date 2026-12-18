import { notFound } from "next/navigation";
import { LoginScreen } from "@/app/login/login-screen";
import { devPagesEnabled } from "@/lib/dev-pages";

export const dynamic = "force-dynamic";

/** DEV ONLY (404 in production): the sign-in page on its "Check your email" screen; nothing is sent. */
export default function LoginDevPage() {
  if (!devPagesEnabled()) notFound();
  return <LoginScreen next="/app" prospect="" referral="" expired={false} deleted={false} initial={{ status: "sent", email: "you@company.sg" }} />;
}
