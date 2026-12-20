# SlotLock SG

Self-serve micro-SaaS for small Singapore home-service contractors (starting with aircon servicing).
Send a quote on WhatsApp in 10 seconds, the homeowner pays a PayNow deposit straight to you to lock
the slot, ghosted quotes and unpaid balances get one-tap WhatsApp chases, and paid jobs turn into a
digital warranty card with a Google review button.

Formerly QuoteLock SG. Domain: **slotlocksg.com**. Support: `support@slotlocksg.com`; PDPA requests:
`privacy@slotlocksg.com`. Name, domain and contact emails live in one place: `lib/brand.ts`.

**Money never touches SlotLock.** Deposits and balances go from the homeowner directly to the
contractor's PayNow. The only payment we process is the contractor's own subscription (Stripe).

> ## ⚠️ Before launch: test the PayNow QR with real banking apps
>
> The PayNow QR payload is generated in `lib/paynow.ts` and is unit tested (CRC, lengths, amounts),
> but **you must scan generated QR codes with at least three real Singapore banking apps** (for
> example DBS/POSB digibank, OCBC, UOB TMRW) before launch. For each app, check that:
> the correct payee name appears, the amount is pre-filled and **cannot be edited**, the bill
> reference (invoice number) is shown, and a S$0.01 test payment actually arrives. Test both a
> UEN PayNow ID and a mobile PayNow ID.

---

## Stack

- Next.js 16 (App Router, TypeScript strict, Tailwind CSS 4), `lucide-react`, `qrcode.react`
- Supabase: Postgres, Auth (email magic link only), Row Level Security on every table
- Stripe (subscriptions: Checkout, Customer Portal, webhook), Resend (email)
- Vercel hosting and Vercel Cron
- Vitest + PGlite (in-process Postgres) for unit and RLS tests

## Project layout

```
app/                    Routes (App Router)
  page.tsx              Landing page (static; signup button keeps ?ref= referral codes)
  try/                  No-signup demo sandbox (localStorage only) + demo customer page and invoice
  admin/prospects/      Founder-only prospect admin: add/import, demo links, outreach messages, funnel
  login/, auth/         Magic-link sign-in, callback, sign-out
  onboarding/           old link, redirects to /app (no setup wall)
  app/                  Contractor app (auth required): Quotes, New quote, Money, Settings, Upgrade
  q/[id]/               Public customer quote page + server actions (no login)
  q/[id]/invoice/       Print-ready A4 invoice
  api/billing/          Stripe Checkout and Customer Portal
  api/stripe/webhook    Subscription status sync
  api/cron/digest       9am morning digest (Vercel Cron)
  api/export            "Export my data (CSV)"
  api/demo/open         Records that a prospect opened their demo (called from the browser)
  api/admin/prospects/export  Prospect CSV export (admin only)
  terms/, privacy/      Plain-English legal templates (PDPA-aware)
  support/              Public help page: contact email, optional WhatsApp, FAQ
components/             UI (dashboard, customer page, invoice) - data-source agnostic, reused by the demo
lib/
  db/                   ALL data access (Supabase clients, queries, public whitelist, rate limit)
  brand.ts              Product name, domain, support@ and privacy@ emails, optional WhatsApp support number
  paynow.ts             SGQR / PayNow EMVCo payload + CRC16
  status.ts             Quote status machine (single source of truth)
  money.ts, gst.ts      Integer-cents money maths, GST (9%, inclusive)
  phone.ts              SG phone validation/formatting (stored as 65XXXXXXXX)
  whatsapp.ts           wa.me links and message templates for quotes and chases
  pipeline.ts           Dashboard tabs, ageing (24h amber / 48h red), KPIs, plan limits
  demo-storage.ts       Demo sandbox store on localStorage (seed jobs, real status machine)
  prospects.ts          Prospect status, validation, CSV import, demo links and demo URL params
  templates.ts          Outreach message templates (EDIT THIS to tune the founder's wording)
  referral.ts           Referral codes and links
supabase/migrations/    SQL schema, RLS policies, column grants, triggers
tests/                  Vitest suites (PayNow, phone, money/GST, status machine, RLS, Stage 2, Stage 3)
scripts/smoke-test.mjs  Live end-to-end test against real Supabase
vercel.json             Cron schedule
proxy.ts                Session refresh + redirect to /login for contractor routes
```

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the values (see setup below)
npm run dev                  # http://localhost:3000
npm test                     # unit + RLS tests (no external services needed)
npm run lint
npm run build
npm run screenshots -- /path ...   # with the app running: 360/390/1280px screenshots into ./screenshots
npx tsx scripts/generate-brand-assets.ts   # regenerate icons and the share image after changing the mark
```

**Brand:** colours, radii, type and spacing live in `app/tokens.css` (UI) and `lib/tokens.ts` (SVG, images,
email); a test keeps them identical. The mark's geometry is in `lib/brand-mark.ts`; every icon file
(`app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `public/icons/*`, `app/opengraph-image.png`) is
generated from it. Page titles and share tags go through `pageMeta()` in `lib/seo.ts`.

**First run:** there is no setup wall. A new account lands on "Create your first quote"; the business name
and PayNow ID are asked once, in a sheet, at the first Send (`lib/business.ts`, `saveBusinessAction`).
Everything else is optional in Settings. Defaults: 30% deposit, no GST, 90-day warranty, six aircon presets.

**App layout:** bottom tab bar on phones and a sidebar on desktop (`components/app/app-shell.tsx`). Quotes are
grouped Needs action / Waiting / Locked / Done and Money adds up deposits, balances due and overdue
(`groupQuotes` and `moneySummary` in `lib/pipeline.ts`). Old email links with `?tab=` still open the right group.

**Dev pages:** `/dev/*` (e.g. `/dev/first-run`, the first-run screen with fake actions) render in `npm run dev`,
and in a local `npm start` only with `ENABLE_DEV_PAGES=1`. They 404 in production; never set that variable in Vercel.

## Setup, step by step

### 1. Supabase

1. Create a project at <https://supabase.com> (region: Singapore, `ap-southeast-1`).
2. **SQL:** open *SQL Editor*, paste the whole of `supabase/migrations/0001_init.sql`, run it once. Then do the
   same with `supabase/migrations/0002_stage3.sql` (growth features), `supabase/migrations/0003_digest_once_per_day.sql`
   (one morning digest per contractor per day), `supabase/migrations/0004_quote_defaults.sql` (default deposit
   percent and service presets with prices) and `supabase/migrations/0005_structured_slot.sql` (each quote's slot
   as a date plus a morning/afternoon/late-afternoon window, for the slot board). All are safe to re-run. Always run
   them in order.
3. **Auth > Providers:** keep *Email* enabled with its default settings (magic link works out of the
   box). Disable every other provider.
4. **Auth > URL Configuration:**
   - *Site URL*: your production URL, e.g. `https://slotlocksg.com`
   - *Redirect URLs*: add `https://slotlocksg.com/auth/confirm` and `http://localhost:3000/auth/confirm`
5. **Auth > Email Templates:** paste the branded templates from `supabase/email-templates/` (generated from
   `lib/email-templates.ts` by `npx tsx scripts/write-auth-templates.ts`):
   - *Magic Link*: subject `Your SlotLock sign-in link`, body `magic-link.html`
   - *Confirm signup*: subject `Confirm your email for SlotLock SG`, body `confirm-signup.html`

   Both use a `token_hash` link, so sign-in works even when the email is opened in a different browser
   from the one that asked (common on phones). The page to return to comes from `redirect_to`, which
   `/auth/confirm` only follows when it is a path on this site (`lib/safe-next.ts`).
   **Auth > SMTP Settings is required, not optional:** Supabase's built-in sender only delivers to your
   project team and is heavily rate-limited. Use Resend's SMTP (host `smtp.resend.com`, port 465, user
   `resend`, password: a Resend API key) with the same sender as `EMAIL_FROM`.
6. **Project Settings > API:** copy the URL, `anon` key and `service_role` key into your env vars.

### 2. Stripe

1. *Products > Add product* "SlotLock SG" with two recurring prices in **SGD**:
   S$39.00 monthly and S$390.00 yearly. Copy the price ids to `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_ANNUAL`.
2. **Founder price (S$29/month for life):** *Products > Coupons > New*: amount off S$10.00, currency SGD,
   duration **Forever**, applies to the monthly price only. Then add a *promotion code* on it, e.g.
   `FOUNDER29`. Customers type it on the Checkout page ("Add promotion code").
3. **Webhook:** *Developers > Webhooks > Add endpoint* `https://<your-domain>/api/stripe/webhook` with events
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`,
   `invoice.paid`, `invoice.payment_failed`. Copy the signing secret to `STRIPE_WEBHOOK_SECRET`.
   Local testing: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
4. **Customer Portal:** *Settings > Billing > Customer portal*: enable updating payment methods, viewing
   invoices, cancelling (at period end) and switching between the monthly and annual prices. Save.
5. **Failed payments:** *Settings > Billing > Subscriptions and emails*: turn on Smart Retries and
   "Send emails when card payments fail". The app adds its own banner and a 7-day grace period.
6. Copy the secret key to `STRIPE_SECRET_KEY`.

### 3. Resend (email)

1. Create an account at <https://resend.com>, *Domains > Add domain* (e.g. `slotlocksg.com`), add the DNS
   records it shows (SPF, DKIM, and optionally DMARC) at your DNS provider, wait for "Verified".
2. *API Keys > Create* (sending access) and set `RESEND_API_KEY`.
3. Set `EMAIL_FROM`, e.g. `SlotLock SG <support@slotlocksg.com>` (must use the verified domain). Make sure
   `support@slotlocksg.com` and `privacy@slotlocksg.com` are real mailboxes or forwards: replies and PDPA requests go there.

### 4. Cron (morning digest)

`vercel.json` schedules `GET /api/cron/digest` at `0 1 * * *` (01:00 UTC = **09:00 Asia/Singapore**), plus a
catch-up run at `0 2 * * *` for anyone the first run did not reach within its 50-second budget (Phase 8). Both
are safe at any time: anyone already emailed that Singapore day is skipped. That uses both Vercel Hobby cron slots.
Set `CRON_SECRET` in Vercel; Vercel sends it as a Bearer token and the route rejects anything else.
Test manually: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/digest`.
It answers with `{ day, recipients, sent, skipped, alreadySent, failed }`. Calling it again the same day is safe:
contractors who already got today's digest count as `alreadySent` and get nothing.

### 5. Admin (prospect outreach)

Set `ADMIN_EMAIL` to the email you sign in with. Then sign up once at `/login` with that email (no setup
needed) and open `/admin/prospects`. Anyone else gets a 404 there. If `ADMIN_EMAIL` is empty, nobody is admin.

### 6. Vercel

1. Import the Git repo in Vercel (framework preset: Next.js).
2. Add every variable from `.env.example` for Production (and Preview if you use it).
   Set `NEXT_PUBLIC_SITE_URL` to the production domain.
3. Deploy, then add your custom domain.

## Live smoke test (run once the Supabase keys are in `.env.local`)

```bash
npm run build && npm start      # terminal 1
npm run smoke                   # terminal 2  (add -- --keep to keep the test accounts)
```

`scripts/smoke-test.mjs` creates two throwaway accounts, signs in through the real `/auth/confirm`
route, onboards, creates a quote with the real `createQuoteAction` server action, opens `/q/<id>` and
the invoice **with no cookies** (a homeowner's phone), taps "I've paid" through the real
`customerQuoteAction`, has the owner confirm it, checks that customer-side and cross-account actions
are refused, checks RLS on the live database, then deletes the accounts.
It does not send email (accounts are created with the admin API); sign in once by hand to check the
magic-link email itself.

Stage 3 checks (need `0002_stage3.sql` applied): `/try` works signed out and writes nothing to the database,
a test prospect's demo open is recorded, a third account signing up with a referral code and prospect id is
attributed through the real signup trigger, the activation events are logged, the admin area and prospect
export are 404 for a normal contractor, and Settings shows the referral link. The test prospect and the test
accounts' analytics events are deleted afterwards, so smoke runs do not show up in your funnel.

## How it works

### Status machine (`lib/status.ts`)

```
pending -> deposit_claimed -> slot_locked -> unpaid_balance -> completed
pending -> slot_locked            owner confirms manually, or customer accepts a S$0-deposit quote
slot_locked -> completed          job done with nothing left to pay
deposit_claimed -> pending        owner taps "Not received"
pending | deposit_claimed | slot_locked -> cancelled   (owner)
```

Every change goes through `applyQuoteAction(quote, action, { actor })`. Customer actions can only
claim a deposit, accept a S$0-deposit quote, or flag that they paid the balance. Only the owner can
confirm money arrived. Updates are compare-and-set on the current status, so double taps or a
customer racing the owner can never skip a state.

### Security

- **RLS on every table.** Contractors can only read/write their own `profiles` and `quotes` rows.
  `prospects`, `events` and `rate_limits` have no client access at all.
- **Column grants.** Contractors cannot change billing, verification, invoice numbers, counters, prices
  or ownership, even through the raw Supabase API with their own token.
- **Free plan limit is enforced in the database** (`quotes_before_insert` trigger), not just the UI.
- **Public quote pages** (`/q/[id]`) are rendered on the server via `lib/db/public-quotes.ts`, which
  selects a whitelist of fields and copies them field by field. `owner_id`, emails, billing data and
  other quotes are never sent to the browser. Quote ids are 16 random characters (~93 bits).
- **Customer actions** are server actions that validate the id and action, are **rate limited per IP**
  (Postgres-backed, so it works across serverless instances) and run the status machine as `customer`.
- **Contractor routes** are protected by `proxy.ts` (optimistic) and re-verified on the server in every
  page and action (`lib/db/auth.ts`).

## Growth (Stage 3)

### Demo sandbox (`/try`)

`/try?company=&uen=&phone=&reviewUrl=&p=<prospectId>` opens the real dashboard, customer page and invoice
components with sample jobs in every stage, backed by `lib/demo-storage.ts` (localStorage). Missing or invalid
values fall back to "Apex Aircon Servicing Pte Ltd", UEN 202234567K, phone 9123 4567. Nothing is written to the
database. A banner on every demo page links to signup with the prospect id. "Simulate older than 24h" ages
pending quotes by 30 hours so the amber/red chase flow can be seen at once.

### Prospect tracking and admin

Add prospects one at a time or paste CSV rows `company,uen,phone,email,reviewUrl,trade` (a header row is
skipped; bad rows are listed and skipped; 500 rows per paste). Each prospect gets a personalised demo link and
four ready messages (Day 0 WhatsApp, Day 0 email, Day 3, Day 7) with one-tap WhatsApp or email buttons.
Wording lives in `lib/templates.ts`; set `SENDER` there to sign messages with your name.

Status is the furthest stage reached: not contacted, contacted (you tapped "Mark contacted"), opened (the demo
link was opened), signed up, paying. Filter and sort with the chips; "Export CSV" downloads everything.

### Analytics funnel

Events (`events` table): `signup` (database signup trigger), `first_quote_sent` (the activation metric:
first real quote sent to a customer), `first_deposit_confirmed`, `upgrade` (Stripe webhook), and
`demo_opened`. The first four are recorded once per contractor (unique index). The admin page shows the
outreach funnel (prospects) and the contractor funnel (events).

### Referrals

Settings shows each contractor's link (`/?ref=<code>`) with Copy and WhatsApp Share. When someone signs up
from it and later has an **active** paid subscription, the referrer gets a **S$39 Stripe customer balance
credit** (one month), which Stripe takes off their next invoice automatically, or their first one if they
upgrade later. No Stripe setup is needed for this.

## Decisions (simplest safe option where the spec was open)

- **Cache Components is disabled** (`next.config.ts`). Nearly every page is per-user or per-quote and
  must be fresh on every request; the classic dynamic rendering model is simpler and safer here.
- **"Server route" for public quotes** is implemented as a server-rendered page reading through
  `lib/db/public-quotes.ts` rather than a separate JSON API. Same guarantee, less JS on cheap phones.
- **Invoice numbers** are per contractor (`INV-00001`, ...), assigned atomically by a trigger using a
  `next_invoice_no` counter on the profile. This column is not in the spec's field list but is needed
  for race-free numbering.
- **Extra columns** beyond the spec: `profiles.email`, `service_chips` (legacy, unused), `deposit_percent`, `service_presets`, `digest_enabled`, `last_digest_on`,
  `subscription_plan`, `past_due_since`, `stripe_subscription_id`, referral fields;
  `quotes.balance_claimed_at` (records "I have paid the remaining balance" without changing status);
  `events.user_id`; `prospects.contacted_at`, `signed_up_user_id`.
- **"I have paid the remaining balance"** does not change the status (only the owner can confirm money
  arrived); it sets `balance_claimed_at`, which the Quotes screen shows on that job's card (Needs action).
- **Cancel** is allowed from pending, awaiting confirmation and slot locked; not after the job is done.
- **Manual lock** ("Deposit received, lock slot" on a pending row) asks for confirmation first.
- **Quick-slot presets** show "Tomorrow 2-4 PM" on the chip but save the real date
  ("Tomorrow (Mon, 14 Dec), 2:00 PM - 4:00 PM") so the quote stays unambiguous days later.
- **Last used deposit** is remembered per device (browser storage), defaulting to S$30.
- **Warranty expiry** = service date (Singapore calendar date the job was marked done) + the
  contractor's warranty days.
- **Invoice title** is "Invoice" unless the contractor is GST-registered *and* has entered a GST
  registration number, in which case it is "Tax Invoice" with the 9% GST breakdown (prices inclusive).
- **Rate limits:** 10 customer actions per 10 minutes per IP; 5 sign-in emails per 10 minutes per IP.
  The limiter fails open if the database call fails, so an outage never blocks a homeowner paying.
- **Quote pages** are `noindex` (header and meta) since they contain names and phone numbers.
- **UEN verification** uses ACRA's combined dataset on data.gov.sg (`d_3f960c10fed6145404ca7b821f263b87`,
  `datastore_search` with an exact `uen` filter). Only `uen_status_desc` "Registered"/"Live" counts as
  active. It runs when a UEN is first saved (first-send sheet or Settings) and whenever the UEN changes in Settings, waits at most 4 seconds,
  and any failure saves the profile as unverified. A changed UEN is un-verified by a database trigger
  before re-checking. An optional `DATA_GOV_SG_API_KEY` raises data.gov.sg rate limits.
- **Digest chase links** go to `/app/chase/<id>`, which needs the contractor's session, records the
  chase (so `chase_count` and the message escalation stay right) and redirects to WhatsApp. The digest
  covers ghosted quotes (pending > 24h) and unpaid balances; it is skipped on days with neither, and a
  contractor gets at most one per Singapore day. The cron claims the day in the database before sending
  (`profiles.last_digest_on`, compare-and-set in `claim_digest`, so even two runs at the same moment cannot
  both send), and the Resend idempotency key `digest-<id>-<day>` stays as a second guard. Only genuine failures
  count as `failed`: a Resend 409 for a reused key means it already went out and counts as `alreadySent`.
  After a genuine failure the claim is given back so a later run that day can retry; if the database is
  down the digest is skipped rather than risk sending two. Logic: `lib/digest-run.ts`.
- **Instant "customer says they paid" email** is sent with `after()` so the homeowner's tap is never
  slowed by email; it links to the Needs action group on the Quotes screen, where the contractor confirms.
- **Emails use Resend's REST API directly** (no SDK) to keep dependencies small.
- **Stripe webhook** re-reads the customer's subscriptions from Stripe on every handled event instead
  of trusting the event payload, so out-of-order or retried events always converge on the true state.
- **Grace period:** `past_due` keeps full access for 7 days from the first failure (stored as
  `past_due_since`, not reset by retries), with a red banner and an "Update card" button to the
  Customer Portal. After 7 days new quotes are blocked (UI and database trigger); existing jobs and
  customer pages keep working. `canceled` falls back to the free plan rules.
- **Founder price** is a Stripe coupon (S$10 off forever) entered as a promotion code at Checkout, so no
  extra code paths are needed and Stripe enforces "for life" as long as the subscription continues.
- **Refund policy** (in /terms): subscription fees are non-refundable except billing errors reported
  within 30 days or where the law requires; cancellation takes effect at the end of the paid period.
- **Account deletion** is self-serve (Settings > Your data > Delete my account, typed `DELETE` to confirm).
  It cancels any live Stripe subscription immediately with no proration, then deletes the Supabase Auth user;
  the database cascades that to the profile and all quotes (customer links stop working), and analytics events,
  referrals and prospect rows keep only an anonymous row. If Stripe cannot be reached nothing is deleted, so a
  deleted account can never keep billing. The Stripe customer and its invoices are kept as billing records.
  Signing up again with the same email starts a fresh account (including the 10 free jobs).
- **Support** is a public `/support` page (FAQ plus contact). The app header has a Help link and every page
  (landing, legal, support, contractor app) shares one footer with Support, Terms and Privacy.
- **Deposit disputes** (in /terms): we never hold the deposit, so refunds and disputes are between contractor and
  homeowner; a status in the app records taps, not proof of payment.
- **CSV export** includes every job with amounts in dollars; cells starting with = + - @ are prefixed
  with `'` to prevent spreadsheet formula injection, and a UTF-8 BOM keeps non-English names intact in Excel.

### Stage 3 decisions

- **Demo opens are recorded from the browser**, by a POST to `/api/demo/open` after the page loads, not
  during server rendering. WhatsApp and email link previews fetch the URL too and would otherwise mark every
  prospect "opened" the moment you send the message. Repeat loads in the same browser session count once;
  the endpoint is rate limited per IP and always answers 204.
- **Signup attribution travels as Supabase user metadata.** The login form passes `{ ref, prospect_id }` to
  `signInWithOtp`. Supabase stores it only when the account is created, and the signup trigger validates it,
  sets `referred_by` and marks the prospect `signed_up`. This works when the magic link is opened in a
  different browser (no cookies or URL parameters needed), only ever applies to new accounts, and bad
  values can never block a signup. A prospect is attributed to the first account only; self-referral is ignored.
- **Referral reward is a customer balance credit, not a coupon.** Applying a coupon to a subscription
  replaces its existing discount, which would remove a founder's S$29 price. The credit is S$39 for everyone.
  "Pays" means the referred contractor's subscription is `active` (a trial does not count). The webhook checks
  on every paid sync and is idempotent (`referral_credited` flag plus a Stripe idempotency key), so a failed
  credit is retried by Stripe's webhook retries and is never given twice.
- **Referral links point at the landing page** (`/?ref=`) so the referred contractor sees what it is first.
  The landing page stays static; its signup buttons read `ref` from the address bar when tapped.
- **Demo sample customers all use the demo company's own phone number**, so WhatsApp buttons in the demo
  open a chat with yourself, never with a stranger. The demo customer page says "do not pay this QR"
  (the QR is a real PayNow code for the demo UEN), and the demo never shows the ACRA verified badge.
- **Demo quotes live only on the device that made them.** Opening a demo quote link elsewhere shows a
  friendly "open the demo on this device" page.
- **Admin is one email** (`ADMIN_EMAIL`). Non-admins get a 404 for the page and the CSV export.
- **Referral codes:** if two accounts would get the same code, the second gets a random one, so signup never
  fails on a code clash.
- **Privacy policy** now covers prospect data (public business contact details, demo opens) and says demo
  data stays in the browser.

## Launch checklist

1. **Supabase:** production project in Singapore; run `0001_init.sql`, `0002_stage3.sql`, `0003_digest_once_per_day.sql`, `0004_quote_defaults.sql`, `0005_structured_slot.sql`, `0006_languages.sql`, `0007_proof_hold_reslot.sql`, `0008_quote_warranty.sql`, then `0009_service_reminders.sql`; email-only auth;
   Site URL and Redirect URLs set to the production domain; magic-link email template updated (Setup > Supabase, step 5);
   optionally Resend SMTP for sign-in emails.
2. **Stripe live mode:** recreate the product, both SGD prices, the founder coupon and `FOUNDER29` promotion
   code, the webhook endpoint (live signing secret) and the Customer Portal settings in **live** mode; switch
   all `STRIPE_*` env vars to live values; turn on Smart Retries and failed-payment emails.
3. **Resend:** domain verified (SPF, DKIM, DMARC); `EMAIL_FROM` on that domain; send yourself a test digest.
4. **Vercel:** every variable from `.env.example` set for Production; `NEXT_PUBLIC_SITE_URL` is the real
   domain; custom domain added; `CRON_SECRET` set; check the cron job appears under *Settings > Cron Jobs* and
   test it with the curl command above.
5. **PayNow QR test with three real banking apps** (see the warning at the top): correct payee, locked amount,
   bill reference shown, S$0.01 arrives; UEN and mobile PayNow IDs.
6. **Legal review:** have a Singapore lawyer review `/terms` and `/privacy` (they are templates). Check that
   `support@slotlocksg.com` and `privacy@slotlocksg.com` receive mail. Optionally set `NEXT_PUBLIC_SUPPORT_WHATSAPP`.
7. **Smoke test against production:** `npm run build && npm start` with production keys, then
   `npm run smoke` (passes = core money loop, RLS and Stage 3 checks are good).
8. **Admin:** set `ADMIN_EMAIL`, sign up with it, edit `SENDER` in `lib/templates.ts`, add a first prospect and
   open its demo link on your phone to see it marked "Opened demo".
9. **On a real phone at 360px:** send yourself a quote, pay a S$0.01 deposit, confirm, mark done, check the
   warranty card and print an invoice to PDF.

## Needs the founder's manual action

- Run `supabase/migrations/0002_stage3.sql`, `0003_digest_once_per_day.sql`, `0004_quote_defaults.sql`,
  `0005_structured_slot.sql`, `0006_languages.sql`, `0007_proof_hold_reslot.sql`, `0008_quote_warranty.sql`, then `0009_service_reminders.sql`, in the Supabase SQL editor (production and any other project). Until 0003 is applied
  the digest cron fails; until 0004 is applied the dashboard and Settings fail (they read `deposit_percent` and
  `service_presets`); until 0005 is applied, new quotes save without a slot date, so they never appear on the board; until 0006 is applied, the app runs in
  English only and the language switch does not save; until 0007 is applied, there is no 24-hour hold, no
  "Pick another time" and no payment screenshots (the private `payment-proofs` bucket comes with 0007); until 0008
  is applied, quotes follow the current warranty setting instead of keeping their own; until 0009 is applied,
  "Remind" in Repeat business opens WhatsApp but cannot hide the customer for 30 days.
- API keys and secrets: Supabase URL/anon/service role, Stripe secret + webhook secret + price ids, Resend API
  key, `CRON_SECRET`, `ADMIN_EMAIL`, `IDENTITY_HASH_SECRET` (Phase 9; never change it once in use), optional
  `DATA_GOV_SG_API_KEY`.
- Stripe dashboard setup (products, prices, founder coupon + promotion code, webhook, Customer Portal).
- Resend domain DNS records.
- Supabase magic-link email template and redirect URLs.
- Scan the PayNow QR with three real banking apps.
- Legal review of the Terms and Privacy Policy.
- Set your name in `lib/templates.ts` (`SENDER`) and review the outreach wording.
- Create the `support@slotlocksg.com` and `privacy@slotlocksg.com` mailboxes (or forwards).
- `NEXT_PUBLIC_SUPPORT_EMAIL` is no longer used (emails are in `lib/brand.ts`) and can be removed from your env.
- `STRIPE_REFERRAL_COUPON_ID` is no longer used (referrals use a balance credit) and can be removed from your env.
