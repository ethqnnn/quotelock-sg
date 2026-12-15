/**
 * Email content. Pure functions (no I/O) so they can be unit tested.
 * Plain, mobile-friendly HTML with inline styles: no images, no tracking.
 */

import { BRAND_NAME, BRAND_SHORT, SUPPORT_EMAIL } from "./brand";
import { balanceCents, formatSGD, sumCents } from "./money";
import { isGhosted } from "./pipeline";
import { relativeAge } from "./time";
import type { Quote } from "./types";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function layout(title: string, bodyHtml: string, footerHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;padding:20px 16px">
<p style="font-weight:700;margin:0 0 12px">${BRAND_SHORT} <span style="color:#1d5fd6">SG</span></p>
<div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px">
<h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
${bodyHtml}
</div>
<p style="font-size:12px;color:#64748b;margin:16px 0 0">${footerHtml}</p>
<p style="font-size:12px;color:#64748b;margin:8px 0 0">${BRAND_NAME} · Need help? <a href="mailto:${SUPPORT_EMAIL}" style="color:#64748b">${SUPPORT_EMAIL}</a></p>
</div></body></html>`;
}

function button(href: string, label: string, color = "#1d5fd6", textColor = "#ffffff"): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${color};color:${textColor};text-decoration:none;font-weight:600;padding:12px 18px;border-radius:10px;margin:4px 0">${escapeHtml(label)}</a>`;
}

type DigestQuote = Pick<Quote, "id" | "customer_name" | "service_scope" | "total_cents" | "deposit_cents" | "status" | "sent_at" | "chase_count">;

export interface DigestInput {
  companyName: string;
  quotes: DigestQuote[];
  siteUrl: string;
  now: Date;
}

/** The 9am digest. Returns null when there is nothing to chase (the email is skipped). */
export function buildDigestEmail({ companyName, quotes, siteUrl, now }: DigestInput): RenderedEmail | null {
  const ghosted = quotes.filter((q) => isGhosted(q, now)).sort((a, b) => a.sent_at.localeCompare(b.sent_at));
  const unpaid = quotes.filter((q) => q.status === "unpaid_balance");
  if (ghosted.length === 0 && unpaid.length === 0) return null;

  const onTable = sumCents(ghosted.map((q) => q.total_cents));
  const owed = sumCents(unpaid.map((q) => balanceCents(q.total_cents, q.deposit_cents)));
  const parts: string[] = [];
  if (ghosted.length) parts.push(plural(ghosted.length, "quote to chase", "quotes to chase"));
  if (unpaid.length) parts.push(plural(unpaid.length, "balance owed", "balances owed"));
  const summary = `${parts.join(", ")}, ${formatSGD(onTable + owed)} on the table.`;

  const dashboard = `${siteUrl}/app`;
  const chaseHref = (q: DigestQuote, kind: "quote" | "balance") => `${siteUrl}/app/chase/${q.id}${kind === "balance" ? "?kind=balance" : ""}`;

  const line = (q: DigestQuote, kind: "quote" | "balance") => {
    const amount = kind === "balance" ? balanceCents(q.total_cents, q.deposit_cents) : q.total_cents;
    const detail = kind === "balance" ? "balance owed" : `sent ${relativeAge(q.sent_at, now)}${q.chase_count ? `, chased ${q.chase_count}x` : ""}`;
    return {
      html: `<tr><td style="padding:10px 0;border-top:1px solid #f1f5f9"><strong>${escapeHtml(q.customer_name)}</strong> · ${formatSGD(amount)}<br><span style="color:#64748b;font-size:14px">${escapeHtml(q.service_scope)} · ${detail}</span><br>${button(chaseHref(q, kind), kind === "balance" ? "Chase balance on WhatsApp" : "Chase on WhatsApp", "#25D366", "#073e1f")}</td></tr>`,
      text: `- ${q.customer_name}, ${formatSGD(amount)} (${detail}): ${chaseHref(q, kind)}`,
    };
  };

  const ghostLines = ghosted.map((q) => line(q, "quote"));
  const unpaidLines = unpaid.map((q) => line(q, "balance"));

  const section = (title: string, lines: { html: string }[]) =>
    lines.length ? `<h2 style="font-size:16px;margin:18px 0 4px">${title}</h2><table style="width:100%;border-collapse:collapse">${lines.map((l) => l.html).join("")}</table>` : "";

  const html = layout(
    escapeHtml(summary),
    `<p style="margin:0 0 8px;color:#334155">Good morning, ${escapeHtml(companyName)}. One tap each and you are done.</p>
${section("Quotes to chase", ghostLines)}
${section("Balances owed", unpaidLines)}
<p style="margin:18px 0 0">${button(dashboard, "Open dashboard")}</p>`,
    `You get this at 9am only on days with something to chase. Turn it off in <a href="${escapeHtml(`${siteUrl}/app/settings`)}" style="color:#64748b">Settings</a>.`,
  );

  const text = [
    `Good morning, ${companyName}. ${summary}`,
    "",
    ...(ghostLines.length ? ["Quotes to chase:", ...ghostLines.map((l) => l.text), ""] : []),
    ...(unpaidLines.length ? ["Balances owed:", ...unpaidLines.map((l) => l.text), ""] : []),
    `Dashboard: ${dashboard}`,
    `Turn off this email: ${siteUrl}/app/settings`,
    `Help: ${SUPPORT_EMAIL}`,
  ].join("\n");

  return { subject: summary.charAt(0).toUpperCase() + summary.slice(1), html, text };
}

export interface PaymentClaimInput {
  companyName: string;
  customerName: string;
  amountCents: number;
  invoiceNumber: string | null;
  kind: "deposit" | "balance";
  siteUrl: string;
}

/** Instant email when a homeowner taps "I have PayNow'd" or "I have paid remaining balance". */
export function buildPaymentClaimEmail(i: PaymentClaimInput): RenderedEmail {
  const what = i.kind === "deposit" ? "deposit" : "remaining balance";
  const tab = i.kind === "deposit" ? "awaiting" : "unpaid";
  const link = `${i.siteUrl}/app?tab=${tab}`;
  const subject = `${i.customerName} says they paid ${formatSGD(i.amountCents)} (${what})`;
  const ref = i.invoiceNumber ? ` for ${i.invoiceNumber}` : "";
  const html = layout(
    escapeHtml(subject),
    `<p style="margin:0 0 12px;color:#334155">Check your bank app for a PayNow transfer of <strong>${formatSGD(i.amountCents)}</strong>${escapeHtml(ref)}, then confirm it so the ${i.kind === "deposit" ? "slot is locked" : "warranty card is issued"}.</p>
<p style="margin:0">${button(link, "Confirm received")}</p>`,
    `Sent by ${BRAND_NAME} for ${escapeHtml(i.companyName)}. ${BRAND_SHORT} never holds your money; payments go straight to your PayNow.`,
  );
  const text = `${subject}.\n\nCheck your bank app for ${formatSGD(i.amountCents)}${ref}, then confirm: ${link}`;
  return { subject, html, text };
}
