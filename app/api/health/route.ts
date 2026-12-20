import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/db/client";

// Never cache: an uptime monitor must see the database as it is now.
export const dynamic = "force-dynamic";

/**
 * Health check for an uptime monitor: 200 {"ok":true,"db":"ok"} when the database answers within
 * 3 seconds, else 503 {"ok":false,"db":"down"}. Shows no versions, settings or error details.
 */
export async function GET() {
  let db: "ok" | "down" = "down";
  try {
    const { error } = await createAdminClient()
      .from("rate_limits")
      .select("key", { head: true })
      .limit(1)
      .abortSignal(AbortSignal.timeout(3000));
    if (!error) db = "ok";
    else console.error("health: database check failed", error.message);
  } catch (e) {
    console.error("health: database check failed", e instanceof Error ? e.message : e);
  }
  const ok = db === "ok";
  return NextResponse.json({ ok, db }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
