import { AUTH_TEMPLATES, buildAuthTemplate, buildDigestEmail, buildPaymentClaimEmail, buildPaymentFailedEmail, buildWelcomeEmail } from "@/lib/email-templates";
import type { Quote } from "@/lib/types";

const SITE = "http://localhost:3126";
const NOW = new Date("2026-12-18T01:00:00Z");

function q(id: string, name: string, job: string, status: Quote["status"], total: number, deposit: number, daysAgo: number, chases = 0) {
  return {
    id,
    customer_name: name,
    service_scope: job,
    total_cents: total,
    deposit_cents: deposit,
    status,
    sent_at: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    chase_count: chases,
  };
}

/** Sample data only: never sent. */
export function sampleEmails(): { name: string; subject: string; html: string; text: string | null }[] {
  const digest = buildDigestEmail({
    companyName: "Apex Aircon Servicing",
    siteUrl: SITE,
    now: NOW,
    quotes: [
      q("a1", "Mrs Tan", "3 × Chemical wash", "pending", 24000, 7200, 2, 1),
      q("a2", "Mr Lim", "3 × General service", "pending", 9000, 2700, 3),
      q("b1", "Mr Chua", "Installation", "unpaid_balance", 98000, 0, 6),
    ],
  })!;
  const auth = (Object.keys(AUTH_TEMPLATES) as (keyof typeof AUTH_TEMPLATES)[]).map((k) => ({
    name: `auth-${k}`,
    subject: AUTH_TEMPLATES[k].subject,
    html: buildAuthTemplate(k).replaceAll("{{ .SiteURL }}", SITE).replaceAll("{{ .TokenHash }}", "sample").replaceAll("{{ .RedirectTo }}", `${SITE}/auth/confirm?next=/app`),
    text: null,
  }));
  return [
    { name: "welcome", ...buildWelcomeEmail({ siteUrl: SITE }) },
    { name: "customer-paid", ...buildPaymentClaimEmail({ companyName: "Apex Aircon Servicing", customerName: "Mr Rajan", amountCents: 1800, invoiceNumber: "INV-00007", kind: "deposit", siteUrl: SITE }) },
    { name: "customer-paid-balance", ...buildPaymentClaimEmail({ companyName: "Apex Aircon Servicing", customerName: "Mr Chua", amountCents: 98000, invoiceNumber: "INV-00004", kind: "balance", siteUrl: SITE }) },
    { name: "digest", ...digest },
    { name: "payment-failed", ...buildPaymentFailedEmail({ siteUrl: SITE, amountCents: 3900 }) },
    ...auth,
  ];
}
