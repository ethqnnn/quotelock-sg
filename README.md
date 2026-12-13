# QuoteLock SG

Self-serve micro-SaaS for small Singapore home-service contractors (starting with aircon servicing).
Send a quote on WhatsApp in 10 seconds, the homeowner pays a PayNow deposit straight to you to lock
the slot, ghosted quotes and unpaid balances get one-tap WhatsApp chases, and paid jobs turn into a
digital warranty card with a Google review button.

**Money never touches QuoteLock.** Deposits and balances go from the homeowner directly to the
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
  page.tsx              Landing page
  login/, auth/         Magic-link sign-in, callback, sign-out
  onboarding/           4-field first-run form
  app/                  Contractor dashboard, settings, upgrade (auth required)
  q/[id]/               Public customer quote page + server actions (no login)
  q/[id]/invoice/       Print-ready A4 invoice
  api/billing/          Stripe Checkout and Customer Portal
  api/stripe/webhook    Subscription status sync
  api/cron/digest       9am morning digest (Vercel Cron)
  api/export            "Export my data (CSV)"
  terms/, privacy/      Plain-English legal templates (PDPA-aware)
components/             UI (dashboard, customer page, invoice) - data-source agnostic
lib/
  db/                   ALL data access (Supabase clients, queries, public whitelist, rate limit)
  paynow.ts             SGQR / PayNow EMVCo payload + CRC16
  status.ts             Quote status machine (single source of truth)
  money.ts, gst.ts      Integer-cents money maths, GST (9%, inclusive)
  phone.ts              SG phone validation/formatting (stored as 65XXXXXXXX)
  whatsapp.ts           wa.me links and message templates for quotes and chases
  pipeline.ts           Dashboard tabs, ageing (24h amber / 48h red), KPIs, plan limits
supabase/migrations/    SQL schema, RLS policies, column grants, triggers
tests/                  Vitest suites (PayNow, phone, money/GST, status machine, RLS, Stage 2)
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
```

## Setup, step by step

### 1. Supabase

1. Create a project at <https://supabase.com> (region: Singapore, `ap-southeast-1`).
2. **SQL:** open *SQL Editor*, paste the whole of `supabase/migrations/0001_init.sql`, run it once.
3. **Auth > Providers:** keep *Email* enabled with its default settings (magic link works out of the
   box). Disable every other provider.
4. **Auth > URL Configuration:**
   - *Site URL*: your production URL, e.g. `https://quotelock.sg`
   - *Redirect URLs*: add `https://quotelock.sg/auth/confirm` and `http://localhost:3000/auth/confirm`
5. **Auth > Email Templates > Magic Link:** replace the link so it works even when the email is
   opened in a different browser from the one that requested it (common on phones):
   ```html
   <h2>Sign in to QuoteLock SG</h2>
   <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app">Sign in</a></p>
   ```
   (Optional) Under *Auth > SMTP Settings* use Resend's SMTP so sign-in emails come from your domain.
6. **Project Settings > API:** copy the URL, `anon` key and `service_role` key into your env vars.

### 2. Stripe

1. *Products > Add product* "QuoteLock SG" with two recurring prices in **SGD**:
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

1. Create an account at <https://resend.com>, *Domains > Add domain* (e.g. `quotelock.sg`), add the DNS
   records it shows (SPF, DKIM, and optionally DMARC) at your DNS provider, wait for "Verified".
2. *API Keys > Create* (sending access) and set `RESEND_API_KEY`.
3. Set `EMAIL_FROM`, e.g. `QuoteLock SG <hello@quotelock.sg>` (must use the verified domain).

### 4. Cron (morning digest)

`vercel.json` schedules `GET /api/cron/digest` at `0 1 * * *` (01:00 UTC = **09:00 Asia/Singapore**).
Set `CRON_SECRET` in Vercel; Vercel sends it as a Bearer token and the route rejects anything else.
Test manually: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/digest`.

### 5. Vercel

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
the invoice **with no cookies** (a homeowner's phone), taps "I Have PayNow'd" through the real
`customerQuoteAction`, has the owner confirm it, checks that customer-side and cross-account actions
are refused, checks RLS on the live database, then deletes the accounts.
It does not send email (accounts are created with the admin API); sign in once by hand to check the
magic-link email itself.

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

## Decisions (simplest safe option where the spec was open)

- **Cache Components is disabled** (`next.config.ts`). Nearly every page is per-user or per-quote and
  must be fresh on every request; the classic dynamic rendering model is simpler and safer here.
- **"Server route" for public quotes** is implemented as a server-rendered page reading through
  `lib/db/public-quotes.ts` rather than a separate JSON API. Same guarantee, less JS on cheap phones.
- **Invoice numbers** are per contractor (`INV-00001`, ...), assigned atomically by a trigger using a
  `next_invoice_no` counter on the profile. This column is not in the spec's field list but is needed
  for race-free numbering.
- **Extra columns** beyond the spec: `profiles.email`, `service_chips`, `digest_enabled`,
  `subscription_plan`, `past_due_since`, `stripe_subscription_id`, referral fields;
  `quotes.balance_claimed_at` (records "I have paid the remaining balance" without changing status);
  `events.user_id`; `prospects.contacted_at`, `signed_up_user_id`.
- **"I have paid the remaining balance"** does not change the status (only the owner can confirm money
  arrived); it sets `balance_claimed_at`, which the dashboard shows on the Unpaid Balance row.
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
  active. It runs on onboarding and whenever the UEN changes in Settings, waits at most 4 seconds,
  and any failure saves the profile as unverified. A changed UEN is un-verified by a database trigger
  before re-checking. An optional `DATA_GOV_SG_API_KEY` raises data.gov.sg rate limits.
- **Digest chase links** go to `/app/chase/<id>`, which needs the contractor's session, records the
  chase (so `chase_count` and the message escalation stay right) and redirects to WhatsApp. The digest
  covers ghosted quotes (pending > 24h) and unpaid balances; it is skipped on days with neither, and a
  Resend idempotency key (per contractor per Singapore day) prevents duplicates on cron retries.
- **Instant "customer says they paid" email** is sent with `after()` so the homeowner's tap is never
  slowed by email; it links to the dashboard tab where the contractor confirms.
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
- **CSV export** includes every job with amounts in dollars; cells starting with = + - @ are prefixed
  with `'` to prevent spreadsheet formula injection, and a UTF-8 BOM keeps non-English names intact in Excel.
