# QuoteLock SG: Build Prompt for Opus 5.5

Act as a senior full-stack SaaS engineer and product builder. Build a complete, production-ready micro-SaaS called "QuoteLock SG" with Next.js (App Router, TypeScript, Tailwind CSS). Work in the three stages below. Finish and verify each stage (build, lint, tests) before starting the next. No placeholder TODOs anywhere.

## 1. Product context

**Customer:** Small independent Singapore home-service contractors (2 to 8 technicians), starting with aircon servicing. They run on WhatsApp and Excel. They will not pay S$150+/month for big field-service software.

**Business model:** Self-serve only. S$39/month after 10 free jobs. Annual plan S$390. A "founder" price of S$29/month locked for life, applied via a coupon code. Zero manual onboarding, because the founder will be in National Service and cannot give support.

**What the product does (the money loop):**
1. The contractor creates a quote in about 10 seconds and sends it as a WhatsApp link.
2. The homeowner opens the link, sees the quote, and pays a small PayNow deposit to lock the slot.
3. Quotes that go unanswered for 24 hours are flagged, with a one-tap WhatsApp chase button.
4. After the job, any unpaid balance is tracked, and the PayNow QR updates to the exact remaining amount.
5. Once fully paid, the customer page becomes a 90-day warranty card with a Google review button.

**Money never touches us.** Deposits go straight from the homeowner to the contractor's PayNow. We never hold funds and never process customer payments. The only thing we charge for is the contractor's subscription (Stripe).

## 2. Stack and rules

- Next.js App Router, TypeScript (strict), Tailwind CSS, `lucide-react`, `qrcode.react`.
- Supabase (Postgres, Auth with email magic link only, Row Level Security on every table).
- Resend for email. Stripe for subscriptions (Checkout plus Customer Portal plus webhook).
- Deploy target: Vercel. Use Vercel Cron for scheduled jobs.
- Mobile first. Many users are on cheap Android phones with slow connections. Keep JS small, avoid heavy libraries, make tap targets large, and test at 360px width.
- Use `https://wa.me/65XXXXXXXX?text=...` deep links for all WhatsApp actions. No paid WhatsApp APIs.
- Provide `.env.example` with every variable, and a README with exact setup steps (Supabase project, SQL migration, Stripe products and webhook, Resend domain, Vercel env vars, cron).
- Put all data access behind a clean `lib/db/` layer so queries are in one place.
- Singapore English, S$ currency, `Asia/Singapore` timezone everywhere.

## 3. Data model (Supabase SQL migration, with RLS)

- `profiles`: id (auth user), company_name, uen, paynow_proxy_type ('uen' | 'mobile'), paynow_proxy_value, business_whatsapp, google_review_url, default_warranty_days (default 90), gst_registered (bool), gst_reg_no (nullable), uen_verified (bool), uen_verified_name (nullable), subscription_status, stripe_customer_id, free_jobs_used, created_at.
- `quotes`: id (public random id, 12+ chars, unguessable, not sequential), owner_id, customer_name, customer_phone (stored as 65XXXXXXXX), service_scope, proposed_slot, total_cents, deposit_cents, status, created_at, updated_at, sent_at, deposit_claimed_at, deposit_confirmed_at, job_done_at, fully_paid_at, warranty_expiry, invoice_number, last_chased_at, chase_count.
- `prospects` (admin only): id, company, uen, phone, email, review_url, trade, created_at, first_opened_at, open_count, signed_up (bool).
- `events` (light analytics): id, type, prospect_id, quote_id, created_at.

**Status machine** (enforce in one place, with tests):
`pending` -> `deposit_claimed` (customer tapped "I've paid", awaiting contractor confirmation) -> `slot_locked` (contractor confirmed money arrived) -> `unpaid_balance` (job done, balance > 0) -> `completed`.
Also allowed: `pending` -> `slot_locked` directly if the contractor confirms manually; `slot_locked` -> `completed` if balance is 0; `cancelled`.
If deposit is 0, the customer taps "Accept Quote", which goes straight to `slot_locked`.

**Security rules:**
- Public quote pages read through a server route that returns only the fields the customer needs. Never expose owner_id, other quotes, or contractor private data.
- Customer actions ("I've paid", "I've paid the balance", "Accept") go through server actions that validate the quote id and the allowed status transition, and are rate limited per IP.
- All contractor routes require auth. Owners can only read and write their own rows.

## 4. Stage 1: Core money loop

**Auth and onboarding:** Magic-link login. First login shows a 4-field onboarding form (Company Name, UEN, Business WhatsApp, PayNow ID type and value). The Google review URL and warranty days can be set later in Settings.

**Dashboard (`/app`):**
- KPI strip: "Money Left on the Table" (unaccepted quotes older than 24h, in S$), "Unpaid Balances Owed", "Locked and Collected". Compute in S$ from cents.
- 10-Second Quick Quote form: Customer Name, SG mobile (8 digits starting 3, 6, 8 or 9, auto-formatted to 65XXXXXXXX with validation), Service Scope (chips: "Aircon Chemical Wash", "Aircon General Servicing", "Aircon Gas Top-up", "Aircon Install", plus custom text; chips configurable in Settings), Proposed Slot (free text with quick presets like "Tomorrow, 2:00 PM - 4:00 PM"), Total Price, Deposit (default S$30 with a 0 option). Remember the last used deposit.
- Primary button "Send Quote via WhatsApp": saves the quote, creates `/q/[id]`, opens `wa.me` with a polite Singapore-style message plus the link.
- Pipeline tabs: All Jobs, Ghosted Quotes, Awaiting Confirmation, Slot Locked, Unpaid Balances, Completed.
  - Pending rows older than 24h turn amber, and older than 48h turn red, with a one-tap "Chase Quote on WhatsApp" button. Chase messages vary by `chase_count` (polite first nudge, then a slot-availability nudge, then a final one). Update `last_chased_at` and `chase_count`.
  - Awaiting Confirmation rows show "Customer says they paid S$X. Check your bank app." with buttons "Received" and "Not received" (reverts to pending and offers a WhatsApp message to the customer).
  - Slot Locked rows have "Mark Job Done" (moves to Unpaid Balance if total minus deposit is greater than 0, else Completed).
  - Unpaid Balance rows show the exact remaining balance, "Chase Balance on WhatsApp" (links to `/q/[id]`), and "Mark Fully Paid".
  - Every row has "PDF Invoice" and "Preview Customer View".
  - Include an optional demo toggle "Simulate older than 24h" that only appears in demo sandbox mode (see Stage 3).
- Free plan limit: after 10 jobs, creating a new quote shows an upgrade prompt linking to Stripe Checkout. Existing jobs stay accessible.

**Customer page (`/q/[id]`), mobile first and trust-focused:**
- Stage A (pending): Company name, UEN with the verified badge ONLY if `uen_verified` is true (otherwise show "UEN provided by merchant", never claim verification), service scope, slot, total, deposit. Show the PayNow QR for the deposit amount, a "Copy PayNow ID" button, and a large green "I Have PayNow'd" button that sets `deposit_claimed` and offers a one-tap WhatsApp message to the contractor. If deposit is 0, show "Accept Quote".
- After tapping, show "Thanks. [Company] will confirm your slot shortly" and the WhatsApp button.
- Stage B (unpaid balance after job done): QR switches to the exact remaining balance, "Download Invoice" button, and "I Have Paid Remaining Balance" which notifies the contractor to confirm and mark paid.
- Stage C (completed): 90-day Digital Warranty Certificate with service date, warranty expiry, company details, invoice button, and a prominent "Rate Our Service on Google (10 Seconds)" button to the contractor's review URL (hide the button if no URL is set).
- Footer: "Powered by QuoteLock SG" linking to the landing page with a UTM tag.

**PayNow QR (critical, must be correct):**
Generate the standard SGQR PayNow payload as an EMVCo merchant-presented string. Implement in `lib/paynow.ts` with unit tests:
- Tag 00 = "01"; Tag 01 = "12" (dynamic, with amount).
- Tag 26 (merchant account info): sub-tag 00 = "SG.PAYNOW"; 01 = proxy type ("2" for UEN, "0" for mobile); 02 = proxy value (UEN uppercase, or mobile as +65XXXXXXXX); 03 = editable flag ("0" so the amount cannot be changed); 04 = expiry date YYYYMMDD (optional, default 30 days).
- Tag 52 = "0000"; Tag 53 = "702"; Tag 54 = amount with 2 decimals; Tag 58 = "SG"; Tag 59 = merchant name (truncate to 25 chars); Tag 60 = "Singapore"; Tag 62 sub-tag 01 = bill reference (invoice number, max 25 chars).
- Tag 63 = CRC16-CCITT (poly 0x1021, init 0xFFFF), computed over the full string including the "6304" prefix, output as 4 uppercase hex characters.
- Write unit tests (known CRC vector, length-prefix correctness, amount formatting). Add a clearly visible note in the README telling the founder to scan the generated QR with at least three real Singapore banking apps before launch.

**Invoice page (`/q/[id]/invoice`):** Print-ready A4 layout with `@media print` CSS and a "Print / Save as PDF" button. Show invoice number, date, company name, UEN, customer name and phone, itemized service, total, deposit paid, balance due, and the PayNow QR if unpaid. Title the document "Invoice" by default. Only if `gst_registered` is true, title it "Tax Invoice", show the GST registration number, and show the GST breakdown (price is GST-inclusive, 9%).

## 5. Stage 2: Retention, trust, billing

- **Morning digest email** (Vercel Cron, 9:00 Asia/Singapore, skip if nothing to chase): "3 quotes to chase, 1 balance owed, S$X on the table." Each line has a one-tap WhatsApp chase link and a link to the dashboard. Include an unsubscribe toggle in Settings. Use Resend.
- **Instant email** to the contractor when a customer taps "I've paid", with a "Confirm received" deep link to the dashboard.
- **UEN verification:** On saving a UEN, look it up against the ACRA entity dataset published on data.gov.sg (find the current API in the official docs). If found and active, set `uen_verified` and store the registered name. If the lookup fails or the network is down, save as unverified and never block the user. Show the badge on customer pages only when verified.
- **Stripe:** Checkout for monthly S$39 and annual S$390, a coupon for the S$29 founder price, Customer Portal link in Settings, and a webhook that updates `subscription_status`. Handle failed payments with a clear in-app banner and a 7-day grace period.
- **Settings page:** company profile, PayNow ID, service chips, GST toggle, digest toggle, billing, and "Export my data (CSV)".
- **Legal pages:** `/terms` and `/privacy` written in plain English for Singapore (PDPA-aware): we are software only, we do not hold funds, contractors are responsible for their own jobs, quotes and refunds, and a clear cancellation and refund policy. Add a short disclaimer that these are templates and the founder should have them reviewed.

## 6. Stage 3: Growth machinery

- **No-signup demo sandbox (`/try`):** Opens with URL parameters `?company=&uen=&phone=&reviewUrl=&p=<prospectId>` prefilled with realistic defaults ("Apex Aircon Servicing Pte Ltd", UEN "202234567K", phone "91234567"). It runs fully on localStorage (wrapped in `lib/demo-storage.ts`) with fake jobs, includes the "Simulate older than 24h" toggle, and shows the full flow including the customer view and invoice. A persistent banner says "Demo mode. Create a free account to send real quotes", and the signup button carries the prospect id so we can mark `signed_up`.
- **Prospect tracking:** When `/try?p=` loads, record `first_opened_at` and increment `open_count` through a lightweight server call. This tells the founder who opened the demo so follow-ups go only to engaged prospects.
- **Prospect admin (`/admin/prospects`, protected by an `ADMIN_EMAIL` env check):**
  - Add one prospect, or bulk paste CSV rows `company,uen,phone,email,reviewUrl,trade`.
  - Generate each personalised demo link, with a "Copy link" button.
  - For each prospect, generate ready-to-send message text for Day 0 WhatsApp, Day 0 email, Day 3 follow-up, and Day 7 final message, with the company name and demo link filled in. One-tap `wa.me` button per message.
  - Table with status: not contacted, contacted, opened, signed up, paying. Sort and filter by status. Buttons to mark contacted and a CSV export.
  - Message templates live in one editable file (`lib/templates.ts`) so the founder can tune them.
- **Landing page (`/`):** One scroll, mobile first, headline about not losing jobs to ghosting, 3 benefits (lock slots with a deposit, chase ghosted quotes in one tap, chase unpaid balances and get paid), a 60-second demo area, pricing (10 free jobs, S$39/month, annual option), FAQ (how deposits work, we never touch your money, does it need WhatsApp API: no), and a signup button.
- **Light analytics:** Log key events (signup, first quote sent, first deposit confirmed, upgrade) to the `events` table and show a small funnel on the admin page. The key activation metric is "sent first real quote to a customer".
- **Referral:** A simple shareable link in Settings; one free month credited when a referred contractor pays (implement via a Stripe coupon or credit).

## 7. Quality and acceptance tests

Before saying you are done, verify all of these and report results:
1. `npm run build` and `npm run lint` pass with zero errors.
2. Unit tests pass for: PayNow payload and CRC, SG phone formatting and validation, status machine (all allowed and blocked transitions), money math in cents (no floating point errors), GST calculation.
3. A quote created on one browser opens correctly in a different browser or device with no login.
4. The customer cannot move a quote past `deposit_claimed` on their own. Only the owner can confirm.
5. One contractor cannot read another's quotes (test RLS).
6. The demo sandbox works with no account and does not write to the database.
7. The page works at 360px width, tap targets are at least 44px, and Lighthouse mobile performance is reasonable.
8. Empty states, loading states, and error states exist for every page.
9. The invoice prints cleanly on A4 with no browser UI clutter.

## 8. Execution instructions

1. Scaffold the project, write the SQL migration, set up the data layer, and build Stage 1. Run build, lint, and tests. Summarize before continuing.
2. Build Stage 2, then verify.
3. Build Stage 3, then verify.
4. Finish with: the README, a launch checklist (Supabase, Stripe live mode, Resend domain, cron, three-bank-app QR test, legal review), and a short list of anything that needs the founder's manual action, such as API keys.
5. Do not add features beyond this spec. If something is ambiguous, choose the simplest safe option and note your decision in the README.
