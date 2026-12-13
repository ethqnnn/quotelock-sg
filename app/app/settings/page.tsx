import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/db/auth";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await requireProfile();
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Settings</h1>
        <Link href="/app" className="btn btn-ghost">
          Back to jobs
        </Link>
      </div>
      <SettingsForm profile={profile} />
    </>
  );
}
