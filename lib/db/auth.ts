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

export function isOnboarded(p: Profile | null): boolean {
  return Boolean(p?.company_name && p.uen && p.paynow_proxy_type && p.paynow_proxy_value && p.business_whatsapp);
}

/** For contractor pages: must be signed in and onboarded. */
export async function requireProfile(): Promise<Profile> {
  await requireUser();
  const profile = await getMyProfile();
  if (!profile || !isOnboarded(profile)) redirect("/onboarding");
  return profile;
}
