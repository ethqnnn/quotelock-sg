import { redirect } from "next/navigation";

/**
 * The old setup wall. There is no mandatory setup any more (redesign Phase 2): business details are
 * asked for when the first quote is sent. Kept so old links and bookmarks still land somewhere useful.
 */
export default function OnboardingPage() {
  redirect("/app");
}
