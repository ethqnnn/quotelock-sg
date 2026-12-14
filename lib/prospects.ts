/**
 * Prospects (founder outreach) and demo-link parameters. Pure functions: shared by the admin page,
 * the CSV import, the demo sandbox and the tests.
 */

import { parseCsv } from "./csv";
import { normalizeSgPhone } from "./phone";
import { normalizeUen, validateHttpsUrl, type FieldErrors, type Validated } from "./validation";

export interface Prospect {
  id: string;
  company: string;
  uen: string | null;
  phone: string | null;
  email: string | null;
  review_url: string | null;
  trade: string | null;
  contacted_at: string | null;
  created_at: string;
  first_opened_at: string | null;
  open_count: number;
  signed_up: boolean;
  signed_up_user_id: string | null;
}

/** A prospect plus whether the account they created is on a paid plan. */
export interface ProspectWithPlan extends Prospect {
  paying: boolean;
}

export type NewProspect = Pick<Prospect, "company" | "uen" | "phone" | "email" | "review_url" | "trade">;

export const PROSPECT_STATUSES = ["not_contacted", "contacted", "opened", "signed_up", "paying"] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export const PROSPECT_STATUS_LABEL: Record<ProspectStatus, string> = {
  not_contacted: "Not contacted",
  contacted: "Contacted",
  opened: "Opened demo",
  signed_up: "Signed up",
  paying: "Paying",
};

/** The furthest stage a prospect has reached. */
export function prospectStatus(p: Pick<ProspectWithPlan, "contacted_at" | "first_opened_at" | "signed_up" | "paying">): ProspectStatus {
  if (p.signed_up && p.paying) return "paying";
  if (p.signed_up) return "signed_up";
  if (p.first_opened_at) return "opened";
  if (p.contacted_at) return "contacted";
  return "not_contacted";
}

export type ProspectSort = "newest" | "company" | "status" | "opened";
export const PROSPECT_SORTS: { id: ProspectSort; label: string }[] = [
  { id: "newest", label: "Newest" },
  { id: "status", label: "Status" },
  { id: "opened", label: "Last opened" },
  { id: "company", label: "Company A-Z" },
];

export function filterAndSortProspects(list: ProspectWithPlan[], status: ProspectStatus | "all", sort: ProspectSort): ProspectWithPlan[] {
  const rank = (p: ProspectWithPlan) => PROSPECT_STATUSES.indexOf(prospectStatus(p));
  const filtered = status === "all" ? [...list] : list.filter((p) => prospectStatus(p) === status);
  const byNewest = (a: Prospect, b: Prospect) => b.created_at.localeCompare(a.created_at);
  switch (sort) {
    case "company":
      return filtered.sort((a, b) => a.company.localeCompare(b.company, "en-SG", { sensitivity: "base" }));
    case "status":
      return filtered.sort((a, b) => rank(b) - rank(a) || byNewest(a, b));
    case "opened":
      return filtered.sort((a, b) => (b.first_opened_at ?? "").localeCompare(a.first_opened_at ?? "") || byNewest(a, b));
    default:
      return filtered.sort(byNewest);
  }
}

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateProspect(raw: Record<string, unknown>): Validated<NewProspect> {
  const errors: FieldErrors = {};
  const company = clean(raw.company, 120);
  const uenRaw = clean(raw.uen, 20);
  const phoneRaw = clean(raw.phone, 30);
  const email = clean(raw.email, 200).toLowerCase();
  const reviewRaw = clean(raw.reviewUrl ?? raw.review_url, 500);
  const trade = clean(raw.trade, 40);

  const uen = uenRaw ? normalizeUen(uenRaw) : null;
  const phone = phoneRaw ? normalizeSgPhone(phoneRaw) : null;
  const review_url = reviewRaw ? validateHttpsUrl(reviewRaw) : null;

  if (!company) errors.company = "Enter the company name.";
  if (uenRaw && !uen) errors.uen = "Not a valid UEN (e.g. 202234567K).";
  if (phoneRaw && !phone) errors.phone = "Not an 8-digit SG number.";
  if (email && !EMAIL_RE.test(email)) errors.email = "Not a valid email.";
  if (reviewRaw && !review_url) errors.reviewUrl = "Must be a full https:// link.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { company, uen, phone, email: email || null, review_url, trade: trade || null } };
}

export const CSV_COLUMNS = ["company", "uen", "phone", "email", "reviewUrl", "trade"] as const;
export const MAX_BULK_ROWS = 500;

export interface BulkParseResult {
  rows: NewProspect[];
  errors: { line: number; message: string }[];
}

/** Parse pasted CSV rows `company,uen,phone,email,reviewUrl,trade`. A header row is skipped. */
export function parseProspectCsv(text: string): BulkParseResult {
  const out: BulkParseResult = { rows: [], errors: [] };
  const table = parseCsv(text);
  let overLimit = false;
  table.forEach((cells, i) => {
    const line = i + 1;
    if (i === 0 && cells[0]?.trim().toLowerCase() === "company") return;
    if (out.rows.length >= MAX_BULK_ROWS) {
      if (!overLimit) out.errors.push({ line, message: `Only the first ${MAX_BULK_ROWS} rows are imported at once. Paste the rest separately.` });
      overLimit = true;
      return;
    }
    const raw = Object.fromEntries(CSV_COLUMNS.map((c, j) => [c, cells[j] ?? ""]));
    const v = validateProspect(raw);
    if (v.ok) out.rows.push(v.value);
    else out.errors.push({ line, message: Object.values(v.errors).join(" ") });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Demo sandbox parameters (/try?company=&uen=&phone=&reviewUrl=&p=)
// ---------------------------------------------------------------------------

export const DEMO_DEFAULTS = {
  company: "Apex Aircon Servicing Pte Ltd",
  uen: "202234567K",
  phone: "91234567",
} as const;

export interface DemoParams {
  company: string;
  uen: string;
  /** Stored format 65XXXXXXXX. */
  phone: string;
  reviewUrl: string | null;
  /** Prospect id (uuid) when the link came from the founder's outreach. */
  prospectId: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

function first(v: unknown): string {
  if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : "";
  return typeof v === "string" ? v : "";
}

/** Read demo parameters from a URL query, falling back to realistic defaults for anything invalid. */
export function parseDemoParams(sp: Record<string, unknown>): DemoParams {
  const company = first(sp.company).trim().replace(/\s+/g, " ").slice(0, 100) || DEMO_DEFAULTS.company;
  const uen = normalizeUen(first(sp.uen)) ?? DEMO_DEFAULTS.uen;
  const phone = normalizeSgPhone(first(sp.phone)) ?? normalizeSgPhone(DEMO_DEFAULTS.phone)!;
  const reviewUrl = validateHttpsUrl(first(sp.reviewUrl));
  const p = first(sp.p).trim().toLowerCase();
  return { company, uen, phone, reviewUrl, prospectId: isUuid(p) ? p : null };
}

/** The personalised demo link the founder sends to a prospect. */
export function demoLink(siteUrl: string, p: Pick<Prospect, "id" | "company" | "uen" | "phone" | "review_url">): string {
  const u = new URL("/try", siteUrl);
  u.searchParams.set("company", p.company);
  if (p.uen) u.searchParams.set("uen", p.uen);
  if (p.phone) u.searchParams.set("phone", p.phone.replace(/^65/, ""));
  if (p.review_url) u.searchParams.set("reviewUrl", p.review_url);
  u.searchParams.set("p", p.id);
  return u.toString();
}
