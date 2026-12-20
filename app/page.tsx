import { LandingScreen } from "@/components/landing/landing-screen";
import { pageMeta, SITE_DESCRIPTION } from "@/lib/seo";

export const metadata = pageMeta({ description: SITE_DESCRIPTION, path: "/" });

/** The landing page. Static: the language is picked on the phone, after load (see LandingScreen). */
export default function LandingPage() {
  return <LandingScreen />;
}
