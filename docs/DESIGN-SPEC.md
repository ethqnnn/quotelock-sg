# SlotLock design spec (v2, 16 Dec 2026)

This is now the source of truth for how the app looks and behaves. It replaces the visual direction in `docs/REDESIGN-BRIEF.md` (colours, fonts, Plus Jakarta Sans, the old card layout). The brief's **Rules** section still applies in full.

Reference mockups are in `docs/design-reference/`:

- `phone-app.dc.html`: every phone screen, all four languages, all copy and the translation dictionaries (`T`, `T2`, `T3`, `C`, `C2`, `CONFIRM_LINE`) in the script at the bottom.
- `desktop.dc.html`: the desktop layout.
- `style-guide.dc.html`: tokens, type scale, slot states, buttons.

These files are a design tool's format (custom tags like `<sc-if>`, `<sc-for>`, `{{holes}}`). They will not render in a browser. Read them for exact sizes, colours, spacing, copy and translations, then build the real thing in our Next.js + Tailwind stack. Do not copy the markup in.

---

## 1. Tokens

Put these in `app/tokens.css` (CSS variables) and map them into Tailwind. Remove the old palette (ink #0B1B33, off-white #F7F5F0, accent teal #0FB5A0 as a UI colour) once every screen is moved over.

| Token | Hex | Use |
|---|---|---|
| `--text` | `#172321` | All main text |
| `--sub` | `#586663` | Secondary text (6.2:1 on white) |
| `--line` | `#DDE3E1` | Hairline dividers |
| `--mist` | `#F1F4F3` | Inputs, segmented tracks, quiet panels, desktop sidebar |
| `--tint` | `#E3EFEC` | Tonal (secondary) buttons |
| `--pine` | `#0D5B54` | The ONE action colour: primary buttons, links, selected states |
| `--lock` | `#2BBFAB` | Locked slot fill, brand accent |
| `--lock-ink` | `#04302A` | Text on locked slots |
| `--amber-ink` | `#7A4A00` | "Waiting" status text |
| `--held` | `repeating-linear-gradient(135deg, #F5CF82 0 5px, #FFF3D9 5px 10px)` | Held slot fill (striped) |
| `--red` | `#B93A2B` | Overdue, destructive |
| WhatsApp bubble | `#DCF7D2` | Message previews only |

Page background is white. No gradients anywhere except the striped held pattern.

**Type:** Atkinson Hyperlegible Next (Google Fonts; `next/font/google` as `Atkinson_Hyperlegible_Next`, weights 400/500/700; if next/font doesn't have it, self-host). Fallbacks: Noto Sans SC (Chinese), Noto Sans Tamil (Tamil), loaded only when that locale is active. `font-variant-numeric: tabular-nums` on the app root.

| Role | Size / weight | Tracking |
|---|---|---|
| Money figure (Home) | 46 / 700 | -0.035em |
| Money figure (Money, desktop) | 32 to 36 / 700 | -0.03em |
| Screen title | 28 / 700 (customer page 26) | -0.02em |
| Section heading | 19 / 700 (desktop 20) | -0.01em |
| Body / row titles | 17 / 400 or 700 | 0 |
| Secondary | 15 / 400 | 0 |
| Small (legend, captions) | 13 to 14 | 0 |

Nothing under 13px. Body 17px.

**Shape:** buttons and inputs radius 12 (primary 14), slot cells 8, panels 16, bottom sheets 22 (top corners). 4px spacing grid. Screen side padding 20px on phones. Touch targets at least 44px; main buttons 52 to 56px tall.

---

## 2. Rules (what makes it not look AI-made)

1. **Lists, not cards.** Content sits on white, grouped by space and 1px `--line` dividers. Use a `--mist` panel only for something set apart (QR code, message preview, payment proof, repeat-business prompt). No drop shadows on content.
2. **One action colour.** Each screen has at most ONE solid pine button (the main action). Every other action is a tonal button (`--tint` background, pine text) or a text link.
3. **Sentence case everywhere.** No ALL-CAPS labels, no letter-spaced eyebrows.
4. **No middle dots between facts.** Write "3 × Chemical wash, Thu 17 Dec", not "3 × Chemical wash · Thu 17 Dec". (The mockup strings still contain " · "; the mockup swaps them for ", " (Chinese "，") at render time. Do the swap in the dictionaries themselves.)
5. **Status is a short coloured sentence**, not a coloured badge or dot: amber-ink "No reply for 2 days", pine "Sent proof of the S$18 deposit", red "Overdue, done 9 days ago".
6. **No emoji, no gradients, no glassmorphism, no glow.** Icons: one stroke set at 2px (Lucide is fine), sized 16 to 24.
7. Left-align everything. Money right-aligned in rows.
8. Visible keyboard focus: `outline: 3px solid #7FD9CC; outline-offset: 2px`.

---

## 3. Components to build (in `components/ui` or `components/app`)

- **Button**: `primary` (pine, white text, 56px default, 52 in lists), `tonal` (tint bg, pine text, 44 to 52px), `ghost` (no bg, sub-colour text). Optional leading icon.
- **RoundIconButton**: 44px circle, mist background (back, close, settings).
- **StepProgress**: back button + 4 thin segments (4px tall, pine filled / line empty) + "2/4" in sub.
- **ListRow**: full-width row, divider below, 60 to 66px tall, optional radio on the left and chevron or price on the right.
- **Radio**: 24px circle; selected = pine fill with white check; unselected = 2px `#B4C0BC` ring.
- **Segmented**: mist track, 4px padding, selected segment white with a faint shadow. Used for deposit %, warranty, customer language, desktop language switch.
- **SlotBoard** (the signature element, see section 4).
- **Legend**: three swatches (lock, held stripes, mist) with labels.
- **BottomBar**: sticky white bar, 1px top line, 12/20/26px padding, holds the screen's main button.
- **TabBar** (phone): Home, New (pine 44×30 rounded square with a white plus), Money. Active = pine icon and bold label.
- **Sheet**: bottom sheet, dimmed backdrop `rgba(23,35,33,0.45)`, grabber, 22px top radius.
- **Toast with Undo**: dark (`--text`) bar above the bottom bar, Undo in `#8FE6D8`.
- **SlotTicket** (customer page): left 12px stripe (held pattern or lock teal), slot in 20/700, job and total, status line.

---

## 4. The slot board

The board shows the contractor's week at a glance and doubles as the time picker.

- Phone: rows are days (Wed 16 ... Mon 21), columns are the three windows, labelled `9–12`, `12–3`, `3–6`. Day column 58px, cells 46px tall, 6px gaps.
- Desktop: columns are days, rows are windows (with full names: Morning 9am–12pm etc.). Cells 58px tall.
- Cell states: **locked** (deposit paid): `--lock` fill, customer name in `--lock-ink`. **Held** (quote sent, waiting for deposit or for the contractor to confirm proof): striped `--held`, name in `#5C3800`. **Open**: mist with a faint "+". **Picking** (the slot chosen for the quote being made): white, 2px pine border, pine check.
- Home: tapping an open cell starts a new quote with that slot preselected. Tapping a locked/held cell opens that quote (later; no-op is fine for now).
- New quote step 3 ("When can you go?") uses the same board to pick, plus an "Other day" tonal button for a date picker.
- Desktop: clicking an open cell sets the slot in the Quick quote panel.
- Every cell has an `aria-label` like "Thu 9am – 12pm: Mrs Tan" / "...: Open slot".

This needs quotes to store a **structured slot** (date + window) and a **status** that maps to locked/held. Check what Phase 3 stores today (`lib/slot-presets.ts`, the quotes table) and propose the smallest change.

---

## 5. Screens

Match the mockup for each. Notes on behaviour:

**Phone Home**: header (logo, "Apex Aircon", language chip with globe, settings round button) → greeting → "Owed to you" figure with tonal "See who" → **Needs you** list → **This week** board + legend + tip → **Repeat business** mist panel → tab bar. Keep the current stacked-S app icon; the three-slot mark in the mockup is only a proposal, do NOT replace the brand icon.

**New quote (4 steps)**: 1 Who (name, WhatsApp number with +65, "Paste from WhatsApp", past customers list) → 2 Job (price list rows with radio, price, ⋯ menu; units stepper under the selected row; "Something else"; total in the bottom bar) → 3 When (board) → 4 Check and send (customer's language segmented, WhatsApp preview in the customer's language, review rows each with "Change", pine "Send on WhatsApp").

**Price list menu (⋯)**: sheet with "Edit name or price" and "Remove from my list". Remove shows a toast with Undo (no confirm dialog). "Something else" opens a sheet with name, price and a "Save to my price list" switch (on by default); off = one-off item labelled "This quote only".

**Quote settings**: deposit (None / 20 / 30 / 50%), warranty card (Off / 30 / 90 / 180 days), how you get paid (Straight to my PayNow / Auto-confirm), price list row, language row. Deposit "None" changes the customer page to a "Confirm this slot" button and the WhatsApp message's last line to "Confirm your slot here:".

**Customer page** (`/q/...`), all in the customer's language:
- *Pay*: business name + "Registered business in Singapore" → title → SlotTicket (held stripe, "Slot held for you until 6pm today") → deposit now / balance after → mist QR panel (amount and reference prefilled, reference row with Copy) → tonal "Can't make it? Pick another time" → warranty line (only if warranty on) → WhatsApp link → pine "I've paid S$72".
- *Upload*: after "I've paid": "Send your payment screenshot", dashed drop area, Send / Skip.
- *Waiting*: hourglass, "Thanks! Apex Aircon is checking your payment", ticket still held. Tapping "I've paid" NEVER locks the slot.
- *Reslot*: list of the contractor's open slots; picking one updates the quote and returns to Pay.
- *No deposit*: "Confirm this slot" → "You're booked" with a teal ticket.
- *Auto-confirm mode*: no "I've paid" button; "This page updates by itself once you have paid."

**Money**: two figures split by a vertical line → Who owes you (rows with tonal Remind) → Came in.

**Desktop**: mist sidebar (logo, nav, language segmented 2×2, free-jobs meter) → white main: date + greeting + pine "New quote" → three figures between top and bottom hairlines → left: board then Needs you; right: Quick quote mist panel (inputs, service chips, units, slot from board, total, deposit, preview, pine Send).

---

## 6. Languages

- English, Chinese (Simplified), Malay, Tamil. Contractor picks the **app language** (stored on their profile; default from the browser). Each quote has a **customer language** (defaults to the contractor's) used for the WhatsApp message and the customer page.
- Move every string into `lib/i18n/{en,zh,ms,ta}.ts` with typed keys. Start from the dictionaries in the phone mockup script. Remove the " · " joins as you go (rule 4).
- Dates and times per language: en "Thu 17 Dec, 9am – 12pm"; zh "12月17日（周四）9:00 – 12:00"; ms/ta use 24-hour "9:00 – 12:00".
- Chinese puts the count after the service ("化学清洗 × 3"); other languages put it before.
- The translations were written by me, not native speakers. Add a `// TODO: native review` line at the top of zh/ms/ta files. Do not block on it.
- Emails stay English for now.

---

## 7. New behaviour that needs backend changes (ASK before each migration)

List these in your plan, propose the schema change, and wait for approval before writing any migration:

1. **Structured slots + status** on quotes for the board (section 4).
2. **Payment reference** per quote: 6 characters from an unambiguous alphabet (no 0/O/1/I/L), shown on the customer page and embedded in the PayNow QR's reference field via `lib/paynow.ts`. Do not change the CRC logic without telling me.
3. **Payment proof upload**: private Supabase Storage bucket, images only, max 5 MB, owner-only access by RLS, shown to the contractor through signed URLs. New status "proof sent".
4. **Slot hold**: `hold_until` on the quote (default: 24 hours after sending, shown as an exact time). When it passes with no confirmed payment, the slot shows as open again. Use the existing daily cron or check on read; no new paid services.
5. **Customer reslot**: customer can move the quote to one of the contractor's open slots.
6. **Price list edit/remove/add and one-off items** (presets already live in `service_presets` from 0004).
7. **Quote settings**: `warranty_days` (0/30/90/180), `pay_mode`. Build **auto-confirm as a visible but disabled option labelled "Coming soon"**: it needs Stripe Connect per contractor and is out of scope now.
8. **UI language** on the profile and **customer language** on the quote.
9. **Repeat business**: customers whose last completed job was more than 90 days ago. "Send service reminders" opens WhatsApp chats one at a time with a prefilled message (no bulk sending; we have no WhatsApp API).

Honesty fixes for copy we cannot back up yet:
- The customer page says they will "get a WhatsApp message once it is confirmed" and "a reminder the day before". We cannot send WhatsApp messages automatically. So: after the contractor taps "I got it, lock the slot", open WhatsApp with a prefilled confirmation to the customer (one tap for them). For day-before reminders, add a "Tomorrow's reminders" prompt on Home that opens prefilled chats. Change the customer-page copy to "Apex Aircon will message you..." so it stays true.

---

## 8. Order of work

Commit after each step, keep lint, tests and build green, screenshot at 360, 390 and 1280 wide, don't push.

- **Step A (no DB changes):** tokens, font, components, and restyle every existing app screen, the `/try` demo and `/q` customer page to this spec. Remove the big yellow demo banner from `/try`; use a slim one-line strip instead.
- **Step B:** i18n setup and all four languages for the app and customer page (needs migration 8: ask first).
- **Step C:** slot board (needs migration 1: ask first).
- **Step D:** customer page states: reference code, proof upload, hold, reslot (migrations 2 to 5: ask first).
- **Step E:** price list editing, quote settings, repeat business (migrations 6, 7, 9: ask first).
- Then carry on with Phases 4 to 9 of the brief using this design. Landing page and emails use the same tokens and font.

---

## 9. Pages still on the old palette (clear in Phases 5 and 6)

Step A restyled the signed-in app (`/app/*`), the `/try` demo and the `/q` customer page. The old colour names
(`ink-soft`, `paper`, `accent`, `wait`, `ok`, `overdue`, `brand-*`, `pay-*`) are now aliases in `app/globals.css`
that point at the new tokens, so the pages below still render, but they keep old classes (Tailwind `slate-*`,
`amber-*`, `green-*`, `red-*`, `.card`, `.btn-outline`, `.btn-dark`, `.btn-pay`, `.btn-wa`, `font-extrabold`) or
hard-coded old hex colours. Clear each one, then delete the aliases and legacy button classes from `globals.css`.

| Page or file | What is left |
|---|---|
| Landing `app/page.tsx` | about 29 old classes (Phase 5 redesign) |
| Login `app/login/page.tsx`, `app/login/login-form.tsx` | slate/red classes, `.card` |
| Support `app/support/page.tsx` | slate classes, `.card` |
| Terms and Privacy: `components/ui/legal-page.tsx` (used by `app/terms`, `app/privacy`) | amber notice box, slate text |
| Root error and not-found: `app/error.tsx`, `app/not-found.tsx`, `app/global-error.tsx` | slate/amber classes |
| Admin: `app/admin/layout.tsx`, `error.tsx`, `loading.tsx`, `prospects/page.tsx`, `prospects/forms.tsx` | about 33 old classes (internal only) |
| Invoice document `components/invoice/invoice-document.tsx` (`/q/[id]/invoice`, `/try/q/[id]/invoice`) | slate classes, `font-semibold` headings |
| Emails `lib/email-templates.ts` | hard-coded slate and blue hex colours, old font stack |
| Share image `app/opengraph-image.png`, `twitter-image.png` (`scripts/generate-brand-assets.ts`) | old navy/cream palette, frozen on purpose until Phase 5 |
| `components/ui/logo.tsx` | uses the `paper` alias for the dark variant (landing only) |

The stacked-S icon keeps its own fixed colours (`markColor` in `lib/tokens.ts`); that is not a leftover.

