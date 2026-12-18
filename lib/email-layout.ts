/**
 * The one email layout (Phase 6): table-based HTML with inline styles, 600px wide, light and dark mode
 * safe, preview text, the stacked-S mark from our own site (no tracking), one pine button, a support
 * footer. Pure functions: no I/O, unit tested. Colours come from lib/tokens.ts.
 */

import { BRAND_NAME, SUPPORT_EMAIL } from "./brand";
import { color } from "./tokens";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** The main action: the only solid pine button in an email. */
export function primaryButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px"><tr><td style="border-radius:14px;background:${color.pine}" bgcolor="${color.pine}"><a href="${escapeHtml(href)}" class="sl-btn" style="display:inline-block;padding:14px 22px;font-family:${FONT};font-size:17px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:14px">${escapeHtml(label)}</a></td></tr></table>`;
}

/** A quieter action (tonal): tint background, pine text. */
export function tonalLink(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" class="sl-tonal" style="display:inline-block;margin:6px 0 0;padding:9px 14px;border-radius:12px;background:${color.tint};color:${color.pine};font-weight:700;font-size:15px;text-decoration:none">${escapeHtml(label)}</a>`;
}

export function paragraph(html: string, muted = false): string {
  return `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:${muted ? color.sub : color.ink}" ${muted ? 'class="sl-sub"' : ""}>${html}</p>`;
}

export interface LayoutInput {
  siteUrl: string;
  /** Shown by mail apps after the subject; not visible in the email itself. */
  preheader: string;
  title: string;
  /** Already-escaped HTML. */
  body: string;
  /** Already-escaped HTML: why they got this email. */
  why: string;
}

export function emailLayout({ siteUrl, preheader, title, body, why }: LayoutInput): string {
  const mark = `${siteUrl}/icons/icon-192.png`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>
  @media (prefers-color-scheme: dark) {
    .sl-bg { background:#0f1716 !important; }
    .sl-card { background:#172321 !important; }
    .sl-ink, .sl-ink p, .sl-ink td, .sl-ink h1, .sl-ink strong { color:#f1f4f3 !important; }
    .sl-sub { color:#b4c0bc !important; }
    .sl-line { border-color:#2b3b38 !important; }
    .sl-tonal { background:#21403b !important; color:#bfe9e1 !important; }
    .sl-foot, .sl-foot a { color:#b4c0bc !important; }
  }
  @media (max-width: 620px) { .sl-pad { padding:20px 18px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${color.mist}" class="sl-bg">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sl-bg" style="background:${color.mist}" bgcolor="${color.mist}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="padding:0 4px 14px;font-family:${FONT}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:8px"><img src="${escapeHtml(mark)}" width="28" height="28" alt="" style="display:block;border:0;border-radius:7px"></td>
<td class="sl-ink" style="font-size:18px;font-weight:700;color:${color.ink}">SlotLock <span class="sl-sub" style="font-size:12px;color:${color.sub}">SG</span></td>
</tr></table>
</td></tr>
<tr><td class="sl-card sl-ink sl-pad" bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;padding:28px 28px 24px;font-family:${FONT};color:${color.ink}">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;font-weight:700;color:${color.ink}">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td class="sl-foot" style="padding:16px 4px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${color.sub}">
<p style="margin:0 0 6px">${why}</p>
<p style="margin:0">${BRAND_NAME}. Need help? <a href="mailto:${SUPPORT_EMAIL}" style="color:${color.sub}">${SUPPORT_EMAIL}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
