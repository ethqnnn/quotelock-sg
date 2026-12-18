import "server-only";

import { notFound } from "next/navigation";
import { serverEnv } from "@/lib/server-env";
import { requireUser, type SessionUser } from "./auth";

export function isAdminEmail(email: string | null | undefined): boolean {
  const admin = serverEnv.adminEmail();
  return Boolean(admin && email && email.trim().toLowerCase() === admin);
}

/**
 * Founder-only pages and actions. Anyone else (signed in or not) gets a 404, so the admin area is
 * not even confirmed to exist. If ADMIN_EMAIL is unset, nobody is an admin.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isAdminEmail(user.email)) notFound();
  return user;
}
