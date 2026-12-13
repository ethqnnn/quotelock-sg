import { NextResponse, type NextRequest } from "next/server";
import { getMyProfile, getSessionUser } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { toCsv } from "@/lib/csv";
import { balanceCents, centsToDecimalString } from "@/lib/money";
import { STATUS_LABEL } from "@/lib/status";
import { sgDateString } from "@/lib/time";

/** "Export my data (CSV)": every job the contractor owns, plus their profile in a header block. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/settings", request.url));
  const [profile, quotes] = await Promise.all([getMyProfile(), listMyQuotes(100000)]);

  const header = [
    "invoice_number", "quote_id", "status", "customer_name", "customer_phone", "service_scope", "proposed_slot",
    "total_sgd", "deposit_sgd", "balance_sgd", "created_at", "sent_at", "deposit_claimed_at", "deposit_confirmed_at",
    "balance_claimed_at", "job_done_at", "fully_paid_at", "warranty_expiry", "chase_count", "last_chased_at",
  ];
  const rows = quotes.map((q) => [
    q.invoice_number, q.id, STATUS_LABEL[q.status], q.customer_name, q.customer_phone, q.service_scope, q.proposed_slot,
    centsToDecimalString(q.total_cents), centsToDecimalString(q.deposit_cents),
    centsToDecimalString(balanceCents(q.total_cents, q.deposit_cents)), q.created_at, q.sent_at, q.deposit_claimed_at,
    q.deposit_confirmed_at, q.balance_claimed_at, q.job_done_at, q.fully_paid_at, q.warranty_expiry, q.chase_count, q.last_chased_at,
  ]);

  const csv = toCsv(header, rows);
  const name = (profile?.company_name ?? "quotelock").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-jobs-${sgDateString(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
