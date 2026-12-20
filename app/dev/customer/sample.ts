import type { Lang } from "@/lib/i18n";
import type { PublicQuoteView } from "@/lib/types";

export type SampleState = "pending" | "locked" | "completed" | "balance";

const JOB: Record<Lang, string> = {
  en: "Chemical wash × 2",
  zh: "化学清洗 × 2",
  ms: "Cuci kimia × 2",
  ta: "இரசாயனக் கழுவுதல் × 2",
};

/** A sample quote for the dev page. Never stored, never sent. */
export function sampleView(o: { state: SampleState; pay: "mobile" | "uen"; lang: Lang; warrantyDays: number; gst: boolean; nowMs: number }): PublicQuoteView {
  const now = new Date(o.nowMs).toISOString();
  const done = o.state === "completed" || o.state === "balance";
  return {
    quote: {
      id: "devsample0000000000001",
      customer_name: o.lang === "zh" ? "何女士" : o.lang === "ta" ? "திருமதி ராஜன்" : "Ms Wong",
      customer_phone_masked: "9123 ••67",
      service_scope: JOB[o.lang],
      proposed_slot: "Sat 19 Dec, 12pm – 3pm",
      slot_date: done ? "2026-12-16" : "2026-12-19",
      slot_window: "pm",
      customer_language: o.lang,
      total_cents: 12000,
      deposit_cents: 3600,
      status: o.state === "pending" ? "pending" : o.state === "locked" ? "slot_locked" : o.state === "balance" ? "unpaid_balance" : "completed",
      created_at: now,
      sent_at: now,
      deposit_claimed_at: o.state === "pending" ? null : now,
      deposit_confirmed_at: o.state === "pending" ? null : now,
      balance_claimed_at: o.state === "completed" ? now : null,
      job_done_at: done ? "2026-12-16T07:00:00Z" : null,
      fully_paid_at: o.state === "completed" ? now : null,
      warranty_expiry: o.state === "completed" && o.warrantyDays > 0 ? "2027-03-16T07:00:00Z" : null,
      invoice_number: "INV-00010",
      hold_until: o.state === "pending" ? new Date(o.nowMs + 20 * 3600_000).toISOString() : null,
      proof_uploaded_at: null,
      proof_count: 0,
      moved_at: null,
      move_count: 0,
    },
    merchant: {
      company_name: o.lang === "zh" ? "Apex 冷气服务" : "Apex Aircon Servicing",
      uen: "201912345A",
      uen_verified: true,
      uen_verified_name: "APEX AIRCON SERVICING PTE. LTD.",
      paynow_proxy_type: o.pay,
      paynow_proxy_value: o.pay === "mobile" ? "6591234567" : "201912345A",
      business_whatsapp: "6591234567",
      google_review_url: null,
      gst_registered: o.gst,
      gst_reg_no: o.gst ? "M90371234X" : null,
      warranty_days: o.warrantyDays,
    },
    availability: { taken: false, openSlots: [{ date: "2026-12-21", window: "am" }] },
  };
}
