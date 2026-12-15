import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import type { Profile } from "@/lib/types";
import { createUserClient } from "./client";

export interface SessionUser {
  id: string;
  email: string | null;
}

/** The signed-in user, verified with Supabase Auth (not just the cookie). Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export const getMyProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createUserClient();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return (data as Profile | null) ?? null;
});

/**
 * For contractor pages: must be signed in. There is no setup wall: business details are asked for
 * only when the first quote is sent (see lib/business.ts). The profile row is created by the signup
 * trigger, so a missing one is a real error, not a setup step.
 */
export async function requireProfile(): Promise<Profile> {
  await requireUser();
  const profile = await getMyProfile();
  if (!profile) throw new Error("Your account is not ready yet. Please sign out and sign in again.");
  return profile;
}
