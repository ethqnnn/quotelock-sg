/**
 * The emails SlotLock sends to contractors (Phase 6). Pure functions (no I/O) so they can be unit
 * tested; the layout is in lib/email-layout.ts. English only for launch.
 */

import { BRAND_NAME, BRAND_SHORT, SUPPORT_EMAIL } from "./brand";
import { emailLayout, escapeHtml, paragraph, primaryButton, tonalLink } from "./email-layout";
import { balanceCents, formatMoney, sumCents } from "./money";
import { FREE_JOB_LIMIT, isGhosted } from "./pipeline";
import { GRACE_DAYS } from "./billing";
import { color } from "./tokens";
import type { Quote } from "./types";

export { escapeHtml } from "./email-layout";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "2 days", "1 day", "5 hours". */
function waited(iso: string, now: Date): string {
  const h = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (h < 24) return plural(Math.max(1, Math.floor(h)), "hour", "hours");
  return plural(Math.floor(h / 24), "day", "days");
}

const textFooter = (why: string) => `\n\n--\n${why}\n${BRAND_NAME}. Need help? ${SUPPORT_EMAIL}`;

// ---------------------------------------------------------------------------------------------
// Welcome

export interface WelcomeInput {
  siteUrl: string;
}

/** Once, after a new account's first sign-in. */
export function buildWelcomeEmail({ siteUrl }: WelcomeInput): RenderedEmail {
  const app = `${siteUrl}/app`;
  const subject = `Welcome to ${BRAND_NAME}`;
  const title = "You're in. Send your first quote in 60 seconds.";
  const steps = [
    "Pick the service and a time on your board. SlotLock writes the WhatsApp message for you.",
    "Your customer pays the deposit by PayNow, straight to your bank, to lock the slot. No more no-shows.",
    `Your first ${FREE_JOB_LIMIT} jobs are free. No card needed.`,
  ];
  const why = "You get this once, because you just created a SlotLock account.";
  const html = emailLayout({
    siteUrl,
    preheader: `Your first ${FREE_JOB_LIMIT} jobs are free. Here is how a quote works.`,
    title,
    body:
      steps
        .map(
          (s, i) =>
            `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px"><tr><td valign="top" style="width:30px;font-size:16px;font-weight:700;color:${color.pine}">${i + 1}</td><td style="font-size:16px;line-height:1.5">${escapeHtml(s)}</td></tr></table>`,
        )
        .join("") + primaryButton(app, "Send your first quote"),
    why,
  });
  const text = [title, "", ...steps.map((s, i) => `${i + 1}. ${s}`), "", `Send your first quote: ${app}`].join("\n") + textFooter(why);
  return { subject, html, text };
}

// ---------------------------------------------------------------------------------------------
// Customer says they paid

export interface PaymentClaimInput {
  companyName: string;
  customerName: string;
  amountCents: number;
  invoiceNumber: string | null;
  kind: "deposit" | "balance";
  siteUrl: string;
}

/** Instant email when a homeowner taps "I've paid" on the quote page. */
export function buildPaymentClaimEmail(i: PaymentClaimInput): RenderedEmail {
  const amount = formatMoney(i.amountCents);
  const what = i.kind === "deposit" ? `the ${amount} deposit` : `the ${amount} balance`;
  const ref = i.invoiceNumber ? ` for ${i.invoiceNumber}` : "";
  const subject = `${i.customerName} says they paid ${what}${ref}`;
  const app = `${i.siteUrl}/app`;
  const next = i.kind === "deposit" ? "I got it, lock the slot" : "Paid in full";
  const check = `Check your bank app for ${amount}${i.invoiceNumber ? ` with reference ${i.invoiceNumber}` : ""}. If it's there, open SlotLock and tap “${next}” under Needs you.`;
  const why = `Sent because a customer of ${i.companyName} tapped “I've paid”. ${BRAND_SHORT} never holds your money: PayNow goes straight to your bank.`;
  const html = emailLayout({
    siteUrl: i.siteUrl,
    preheader: `Check your bank app for ${amount}${ref}, then confirm it in SlotLock.`,
    title: subject,
    body:
      paragraph(escapeHtml(check)) +
      paragraph("A customer's tap is only a message, not proof of payment. Always check your own bank app first.", true) +
      primaryButton(app, "Open SlotLock"),
    why: escapeHtml(why),
  });
  const text = `${subject}.\n\n${check}\n\nOpen SlotLock: ${app}` + textFooter(why);
  return { subject, html, text };
}

// ---------------------------------------------------------------------------------------------
// Daily digest

type DigestQuote = Pick<Quote, "id" | "customer_name" | "service_scope" | "total_cents" | "deposit_cents" | "status" | "sent_at" | "chase_count">;

export interface DigestInput {
  companyName: string;
  quotes: DigestQuote[];
  siteUrl: string;
  now: Date;
}

/** The 9am digest. Returns null when there is nothing to chase (the email is skipped). */
export function buildDigestEmail({ companyName, quotes, siteUrl, now }: DigestInput): RenderedEmail | null {
  const noReply = quotes.filter((q) => isGhosted(q, now)).sort((a, b) => a.sent_at.localeCompare(b.sent_at));
  const unpaid = quotes.filter((q) => q.status === "unpaid_balance");
  if (noReply.length === 0 && unpaid.length === 0) return null;

  const onTable = sumCents(noReply.map((q) => q.total_cents));
  const owed = sumCents(unpaid.map((q) => balanceCents(q.total_cents, q.deposit_cents)));
  const parts: string[] = [];
  if (noReply.length) parts.push(plural(noReply.length, "quote with no reply", "quotes with no reply"));
  if (unpaid.length) parts.push(plural(unpaid.length, "balance due", "balances due"));
  const total = formatMoney(onTable + owed);
  const subject = `${parts.join(", ")}: ${total} to collect`;
  const summary = subject.charAt(0).toUpperCase() + subject.slice(1);

  const app = `${siteUrl}/app`;
  const settings = `${siteUrl}/app/settings`;
  const chaseHref = (q: DigestQuote, kind: "quote" | "balance") => `${siteUrl}/app/chase/${q.id}${kind === "balance" ? "?kind=balance" : ""}`;

  const row = (q: DigestQuote, kind: "quote" | "balance") => {
    const amount = formatMoney(kind === "balance" ? balanceCents(q.total_cents, q.deposit_cents) : q.total_cents);
    const status =
      kind === "balance"
        ? "Balance due"
        : `No reply for ${waited(q.sent_at, now)}${q.chase_count ? `, reminded ${q.chase_count === 1 ? "once" : `${q.chase_count} times`}` : ""}`;
    const tone = kind === "balance" ? color.red : color.amberInk;
    const href = chaseHref(q, kind);
    return {
      html: `<tr><td class="sl-line" style="padding:14px 0;border-top:1px solid ${color.line}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font-size:16px;font-weight:700">${escapeHtml(q.customer_name)}</td>
<td align="right" style="font-size:16px;font-weight:700;white-space:nowrap">${amount}</td>
</tr></table>
<div class="sl-sub" style="font-size:15px;color:${color.sub};margin-top:2px">${escapeHtml(q.service_scope)}</div>
<div style="font-size:15px;font-weight:700;color:${tone};margin-top:2px">${escapeHtml(status)}</div>
${tonalLink(href, "Send a reminder on WhatsApp")}
</td></tr>`,
      text: `- ${q.customer_name}, ${amount}. ${status}. Remind: ${href}`,
    };
  };

  const section = (title: string, rows: { html: string }[]) =>
    rows.length
      ? `<h2 style="margin:20px 0 4px;font-size:18px;font-weight:700">${title}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map((r) => r.html).join("")}</table>`
      : "";

  const noReplyRows = noReply.map((q) => row(q, "quote"));
  const unpaidRows = unpaid.map((q) => row(q, "balance"));
  const why = `You get this at 9am only on days with something to chase. <a href="${escapeHtml(settings)}" style="color:${color.sub}">Turn it off in Settings</a>.`;

  const html = emailLayout({
    siteUrl,
    preheader: `Good morning, ${companyName}. One tap each and you're done.`,
    title: summary,
    body:
      paragraph(`Good morning, ${escapeHtml(companyName)}. One tap each and you're done.`) +
      section("No reply", noReplyRows) +
      section("Balance due", unpaidRows) +
      `<div style="height:18px"></div>` +
      primaryButton(app, "Open SlotLock"),
    why,
  });

  const text =
    [
      `Good morning, ${companyName}. ${summary}.`,
      "",
      ...(noReplyRows.length ? ["No reply:", ...noReplyRows.map((l) => l.text), ""] : []),
      ...(unpaidRows.length ? ["Balance due:", ...unpaidRows.map((l) => l.text), ""] : []),
      `Open SlotLock: ${app}`,
    ].join("\n") + textFooter(`You get this at 9am only on days with something to chase. Turn it off: ${settings}`);

  return { subject: summary, html, text };
}

// ---------------------------------------------------------------------------------------------
// Payment failed

export interface PaymentFailedInput {
  siteUrl: string;
  /** e.g. "S$39" */
  amountCents: number | null;
}

/**
 * First failed attempt of a subscription payment. Promises only what the app does today
 * (lib/pipeline.ts hasPaidAccess / canCreateQuote and the 0001 trigger): full access for 7 days,
 * then the free plan's rules, under which quotes stop once the 10 free jobs are used.
 */
export function buildPaymentFailedEmail({ siteUrl, amountCents }: PaymentFailedInput): RenderedEmail {
  const settings = `${siteUrl}/app/settings`;
  const subject = "Your SlotLock payment didn't go through";
  const amount = amountCents ? ` of ${formatMoney(amountCents)}` : "";
  const lines = [
    `We couldn't take your subscription payment${amount}. This usually means the card has expired or the bank declined it.`,
    `Everything keeps working as normal for ${GRACE_DAYS} days while you update your card.`,
    `After ${GRACE_DAYS} days your account goes back to the free plan: if you've used your ${FREE_JOB_LIMIT} free jobs, new quotes pause until the payment goes through. Your existing jobs and your customers' pages keep working.`,
  ];
  const how = "Open Settings, tap “Manage billing, cancel or change plan” and update your card.";
  const why = "Sent because a payment for your SlotLock subscription failed.";
  const html = emailLayout({
    siteUrl,
    preheader: `Everything keeps working for ${GRACE_DAYS} days while you update your card.`,
    title: subject,
    body: lines.map((l) => paragraph(escapeHtml(l))).join("") + paragraph(escapeHtml(how), true) + primaryButton(settings, "Update your card"),
    why: escapeHtml(why),
  });
  const text = [subject + ".", "", ...lines, "", how, `Settings: ${settings}`].join("\n") + textFooter(why);
  return { subject, html, text };
}

// ---------------------------------------------------------------------------------------------
// Supabase auth emails (pasted into the Supabase dashboard; files in supabase/email-templates/)

/**
 * The sign-in link. token_hash works even when the email opens in a different browser from the one
 * that asked (common on phones); redirect_to carries the page to return to, which /auth/confirm
 * reads through the shared redirect guard (lib/safe-next.ts).
 */
export const AUTH_CONFIRM_LINK = "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&redirect_to={{ .RedirectTo }}";

export const AUTH_TEMPLATES = {
  "magic-link": {
    dashboard: "Magic Link",
    subject: "Your SlotLock sign-in link",
    title: "Sign in to SlotLock SG",
    lead: "Tap the button to sign in. The link works once and expires in 1 hour.",
    button: "Sign in",
    preheader: "Your sign-in link. It works once and expires in 1 hour.",
  },
  "confirm-signup": {
    dashboard: "Confirm signup",
    subject: "Confirm your email for SlotLock SG",
    title: "Confirm your email",
    lead: "Tap the button to finish creating your SlotLock account. The link works once and expires in 1 hour.",
    button: "Confirm and sign in",
    preheader: "One tap to finish creating your SlotLock account.",
  },
} as const;

export type AuthTemplate = keyof typeof AUTH_TEMPLATES;

export function buildAuthTemplate(kind: AuthTemplate): string {
  const t = AUTH_TEMPLATES[kind];
  return emailLayout({
    siteUrl: "{{ .SiteURL }}",
    preheader: t.preheader,
    title: t.title,
    body:
      paragraph(escapeHtml(t.lead)) +
      primaryButton(AUTH_CONFIRM_LINK, t.button) +
      `<div style="height:10px"></div>` +
      paragraph("Open it on the phone you want to use SlotLock on.", true) +
      paragraph("Didn't ask for this? You can ignore this email. Nobody can sign in without the link.", true),
    why: "Sent because someone asked to sign in to SlotLock with this email address.",
  });
}
