import "server-only";

import type { NewProspect, Prospect, ProspectWithPlan } from "@/lib/prospects";
import { createAdminClient } from "./client";
import { FUNNEL_EVENTS } from "./events";

/**
 * Prospects have no RLS policies at all: only the service role can touch them. Every caller of the
 * list/insert/update functions below must have passed requireAdmin() first.
 */

const PAID = new Set(["active", "trialing", "past_due"]);

export async function listProspects(): Promise<ProspectWithPlan[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("prospects").select("*").order("created_at", { ascending: false }).limit(5000);
  if (error) throw new Error(`Could not load prospects: ${error.message}`);
  const rows = (data ?? []) as Prospect[];

  const userIds = [...new Set(rows.map((r) => r.signed_up_user_id).filter((x): x is string => Boolean(x)))];
  const paying = new Set<string>();
  for (let i = 0; i < userIds.length; i += 200) {
    const { data: profiles, error: pErr } = await admin
      .from("profiles")
      .select("id, subscription_status")
      .in("id", userIds.slice(i, i + 200));
    if (pErr) throw new Error(`Could not load prospect plans: ${pErr.message}`);
    for (const p of profiles ?? []) if (PAID.has(p.subscription_status)) paying.add(p.id);
  }
  return rows.map((r) => ({ ...r, paying: Boolean(r.signed_up_user_id && paying.has(r.signed_up_user_id)) }));
}

export async function insertProspects(rows: NewProspect[]): Promise<number> {
  if (rows.length === 0) return 0;
  const { data, error } = await createAdminClient().from("prospects").insert(rows).select("id");
  if (error) throw new Error(`Could not save prospects: ${error.message}`);
  return data?.length ?? 0;
}

export async function setProspectContacted(id: string, contacted: boolean): Promise<void> {
  const { error } = await createAdminClient()
    .from("prospects")
    .update({ contacted_at: contacted ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error(`Could not update prospect: ${error.message}`);
}

/** Public: called when /try?p=<id> loads. Returns false for unknown ids. */
export async function recordProspectOpen(id: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("record_prospect_open", { p_id: id });
  if (error) throw new Error(`record_prospect_open failed: ${error.message}`);
  return data === true;
}

export type FunnelCounts = Record<(typeof FUNNEL_EVENTS)[number], number>;

/** Contractor activation funnel, one count per user per step. */
export async function getEventFunnel(): Promise<FunnelCounts> {
  const admin = createAdminClient();
  const entries = await Promise.all(
    FUNNEL_EVENTS.map(async (type) => {
      const { count, error } = await admin.from("events").select("id", { count: "exact", head: true }).eq("type", type);
      if (error) throw new Error(`Could not load funnel: ${error.message}`);
      return [type, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as FunnelCounts;
}
