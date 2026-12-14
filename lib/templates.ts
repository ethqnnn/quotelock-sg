/**
 * Outreach message templates for the prospect admin page (/admin/prospects).
 *
 * EDIT FREELY: this is the one file to tune the founder's outreach wording. Each template gets the
 * prospect's company name, their personalised demo link and their trade (defaults to "aircon").
 * Keep WhatsApp messages short; they are sent from a personal number, one at a time.
 */

/** How messages are signed. Change to your own name, e.g. "Ethan, QuoteLock SG". */
export const SENDER = "QuoteLock SG";

export interface TemplateVars {
  company: string;
  demoLink: string;
  trade: string | null;
}

export type TemplateChannel = "whatsapp" | "email";

export interface OutreachMessage {
  id: "day0_whatsapp" | "day0_email" | "day3_followup" | "day7_final";
  label: string;
  channel: TemplateChannel;
  /** Email only. */
  subject?: string;
  body: string;
}

function trade(v: TemplateVars): string {
  return v.trade?.trim().toLowerCase() || "aircon";
}

export function outreachMessages(v: TemplateVars): OutreachMessage[] {
  const t = trade(v);
  return [
    {
      id: "day0_whatsapp",
      label: "Day 0: WhatsApp",
      channel: "whatsapp",
      body: [
        `Hi ${v.company} team, I built a simple tool for ${t} contractors in Singapore.`,
        "",
        "You send a quote on WhatsApp in 10 seconds, and the customer pays a small PayNow deposit straight to your account to lock the slot. Quotes with no reply get a one-tap follow-up, so fewer jobs are lost to ghosting.",
        "",
        `I set up a demo with your company name already in it. No signup, takes 60 seconds: ${v.demoLink}`,
        "",
        `Would really appreciate your honest feedback. ${SENDER}`,
      ].join("\n"),
    },
    {
      id: "day0_email",
      label: "Day 0: Email",
      channel: "email",
      subject: `${v.company}: stop losing ${t} jobs to ghosting`,
      body: [
        `Hi ${v.company} team,`,
        "",
        `I built QuoteLock SG for small ${t} contractors in Singapore who run their business on WhatsApp.`,
        "",
        "- Send a quote on WhatsApp in 10 seconds",
        "- The homeowner pays a PayNow deposit straight to you to lock the slot (we never touch the money)",
        "- Quotes with no reply after 24 hours, and unpaid balances, get a one-tap WhatsApp chase",
        "- Paid jobs turn into a digital warranty card with a Google review button",
        "",
        "I set up a demo with your company name already filled in. No signup needed, it takes about a minute:",
        v.demoLink,
        "",
        "The first 10 jobs are free. If it is not useful, a one-line reply saying so would help me a lot.",
        "",
        "Thank you,",
        SENDER,
      ].join("\n"),
    },
    {
      id: "day3_followup",
      label: "Day 3: Follow-up",
      channel: "whatsapp",
      body: [
        `Hi ${v.company} team, just following up on the quote tool I sent a few days ago.`,
        "",
        `Most contractors I speak to lose a few jobs a month to customers who go quiet after a quote. The demo shows how a S$30 PayNow deposit locks the slot: ${v.demoLink}`,
        "",
        `Happy to hear what you think, even if it is "not for us". ${SENDER}`,
      ].join("\n"),
    },
    {
      id: "day7_final",
      label: "Day 7: Final message",
      channel: "whatsapp",
      body: [
        `Hi ${v.company} team, last message from me, promise!`,
        "",
        `If chasing quotes and unpaid balances ever becomes a headache, your demo stays here: ${v.demoLink}`,
        "",
        `The first 10 jobs are free, no card needed. All the best with the business. ${SENDER}`,
      ].join("\n"),
    },
  ];
}

/** mailto: link with subject and body filled in. */
export function mailtoLink(email: string | null, subject: string, body: string): string {
  const to = email ? encodeURIComponent(email) : "";
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
