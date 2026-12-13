/**
 * UEN lookup against ACRA's "Entities Registered with ACRA" dataset on data.gov.sg.
 * Dataset: https://data.gov.sg/datasets/d_3f960c10fed6145404ca7b821f263b87/view
 * API: GET https://data.gov.sg/api/action/datastore_search?resource_id=<id>&filters={"uen":"..."}
 *
 * The lookup never blocks the user: any error, timeout or unexpected response is "unknown", and the
 * profile is simply saved as unverified.
 */

export const ACRA_DATASET_ID = "d_3f960c10fed6145404ca7b821f263b87";
const ENDPOINT = "https://data.gov.sg/api/action/datastore_search";

export type UenLookup =
  | { status: "verified"; name: string }
  | { status: "inactive"; name: string; registryStatus: string }
  | { status: "not_found" }
  | { status: "unknown"; reason: string };

/** Statuses ACRA uses for entities that are currently live. */
const ACTIVE_STATUSES = new Set(["registered", "live", "live company"]);

export function interpretAcraResponse(json: unknown, uen: string): UenLookup {
  const result = (json as { success?: boolean; result?: { records?: unknown[] } } | null)?.result;
  if (!(json as { success?: boolean } | null)?.success || !result || !Array.isArray(result.records)) {
    return { status: "unknown", reason: "unexpected response" };
  }
  const record = result.records.find(
    (r): r is { uen: string; entity_name?: string; uen_status_desc?: string } =>
      typeof r === "object" && r !== null && String((r as { uen?: unknown }).uen).toUpperCase() === uen,
  );
  if (!record) return { status: "not_found" };
  const name = String(record.entity_name ?? "").trim();
  const registryStatus = String(record.uen_status_desc ?? "").trim();
  if (ACTIVE_STATUSES.has(registryStatus.toLowerCase())) return { status: "verified", name };
  return { status: "inactive", name, registryStatus };
}

export async function lookupUen(uen: string, opts: { apiKey?: string | null; timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<UenLookup> {
  const normalized = uen.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{9,10}$/.test(normalized)) return { status: "not_found" };

  const url = new URL(ENDPOINT);
  url.searchParams.set("resource_id", ACRA_DATASET_ID);
  url.searchParams.set("filters", JSON.stringify({ uen: normalized }));
  url.searchParams.set("limit", "1");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 4000);
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      headers: opts.apiKey ? { "x-api-key": opts.apiKey } : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return { status: "unknown", reason: `HTTP ${res.status}` };
    return interpretAcraResponse(await res.json(), normalized);
  } catch (e) {
    return { status: "unknown", reason: e instanceof Error ? e.message : "network error" };
  } finally {
    clearTimeout(timer);
  }
}
