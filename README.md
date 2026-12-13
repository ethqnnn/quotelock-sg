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
  api/billing/checkout  Stripe Checkout session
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
tests/                  Vitest suites (PayNow, phone, money/GST, status machine, RLS)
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
3. Webhook, Customer Portal and referral coupon: see Stage 2 section (added with billing).
4. Copy the secret key to `STRIPE_SECRET_KEY`.

### 3. Vercel

1. Import the Git repo in Vercel (framework preset: Next.js).
2. Add every variable from `.env.example` for Production (and Preview if you use it).
   Set `NEXT_PUBLIC_SITE_URL` to the production domain.
3. Deploy, then add your custom domain.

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
