# SlotLock SG: launch readiness

What must be true before cold outreach to contractors, and what can wait until after launch, plus what the
Phase 8 smoke load test measured.

## Before cold outreach

- [ ] Review Terms and Privacy against PDPA and the real data flows, then remove the template notice.
  (The notice is in `components/ui/legal-page.tsx`. The legal text is unchanged since 15 December 2026, except
  that on 20 December 2026 the customer's button name in the Terms became "I've paid". It still uses the old
  status names "Slot Locked" and "Completed"; update those in the same review. On 20 December 2026 Phase 9 added
  the coded-identifier paragraph and the privacy@ line to section 5 of the Privacy page.)

- [ ] Set Supabase *Auth > SMTP Settings* to Resend (README, Setup > Supabase, step 5). Supabase's built-in
  sender only delivers to the project team, so without this, contractors never get their sign-in link.
- [ ] Paste the two branded templates from `supabase/email-templates/` into Supabase (Magic Link and Confirm
  signup, with the subjects in README step 5), then sign in once with a fresh address to check the link.
- [ ] In Stripe, decide whether Stripe also emails customers about failed payment retries (Settings >
  Billing > Subscriptions and emails). SlotLock emails once, on the first failed attempt.

### Identity ledger: release day (Phase 9, migration 0010)

Do these in one sitting, in this order. Between steps 3 and 4, free accounts that have not signed in or sent a
quote since the deploy cannot send quotes (they would see "We could not check your account just now").

- [ ] 1. Generate the key once: `openssl rand -base64 32`. Add it as `IDENTITY_HASH_SECRET` in Vercel *Settings >
  Environment Variables* (Production and Preview) and in your own `.env.local`. Keep a copy somewhere safe.
  Never change it: a new key matches nothing, which resets every count.
- [ ] 2. Deploy the Phase 9 code (it works with or without the migration).
- [ ] 3. Run `supabase/migrations/0010_identity_ledger.sql` in the Supabase SQL Editor.
- [ ] 4. Straight away, on your computer: `npx tsx scripts/identity-backfill.ts`. It must end with "Every
  account's email is registered. Done." It lists any existing accounts that share an identifier with an older
  one (ids only); those are not blocked.
- [ ] 5. Run the checks below, and the Security Advisor again (the `search_path` warning should be gone).
- [ ] 6. Sign in once with your `ADMIN_EMAIL` account (it is marked exempt) and once with a test Gmail address,
  then send a quote from the test account.

```sql
-- a. Contractors' logins cannot write the four protected columns or the exempt flag (all false).
select c, p, has_column_privilege('authenticated', 'public.profiles', c, p) as allowed
from unnest(array['uen', 'paynow_proxy_type', 'paynow_proxy_value', 'business_whatsapp', 'identity_exempt']) c
cross join unnest(array['UPDATE', 'INSERT']) p;

-- b. The ledger has no grants for visitors or contractors (no rows).
select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'identity_ledger' and grantee in ('anon', 'authenticated');

-- c. The ledger has RLS on (true) and no policies (no rows).
select relrowsecurity from pg_class where oid = 'public.identity_ledger'::regclass;
select policyname from pg_policies where schemaname = 'public' and tablename = 'identity_ledger';

-- d. Only the server can call link_identity (false, false).
select has_function_privilege('anon', 'public.link_identity(uuid, text, text)', 'execute'),
       has_function_privilege('authenticated', 'public.link_identity(uuid, text, text)', 'execute');

-- e. All four show {search_path=public} (the first two were fixed by 0010).
select proname, proconfig from pg_proc
where proname in ('touch_updated_at', 'profiles_reset_uen_verification', 'quotes_before_insert', 'link_identity');

-- f. The new indexes exist (5 rows).
select indexname from pg_indexes where schemaname = 'public' and indexname in
  ('quotes_owner_sent_idx', 'events_user_idx', 'events_quote_idx', 'profiles_referred_by_idx', 'identity_ledger_profile_idx');

-- g. After the backfill: free accounts with an email but none registered (0), and the admin is exempt (1 row, true).
select count(*) from public.profiles p
where p.email is not null and not p.identity_exempt
  and not exists (select 1 from public.identity_ledger l where l.profile_id = p.id and l.kind = 'email');
select identity_exempt from public.profiles where identity_exempt;
```

When a genuine contractor is wrongly blocked (a number they took over, a new email), they email support and you
run `npx tsx scripts/identity-support.ts lookup|unlink|reset <email | phone | UEN>` (see the file for what each
does; each change writes an audit row to `events`).

### Reliability (Phase 8)

- [ ] Point an uptime monitor (any free one) at `https://<live domain>/api/health`, checking every 5 minutes.
  It answers 200 `{"ok":true,"db":"ok"}`, or 503 when the database does not answer within 3 seconds.
- [ ] Resend's free plan sends at most 100 emails a day (3,000 a month). Each contractor can get a morning digest,
  plus "says paid" alerts, welcome and payment-failed emails. Move to a paid Resend plan before you have about
  50 active contractors. (The API limit of 10 a second per team is the same on every plan; the app keeps the
  digest to 5 a second and retries a refused email twice.)
- [ ] Vercel cron: there are now two daily jobs, the morning digest (01:00 UTC, 09:00 Singapore) and its catch-up
  (02:00 UTC). That is the Vercel Hobby maximum of two. A future scheduled task must run inside the digest route
  (as the screenshot clean-up does) or needs Vercel Pro.

### Security checks in the dashboards (Phase 7)

- [ ] Supabase *Auth > URL Configuration*: Site URL is the live domain (for example `https://slotlocksg.com`), and
  *Redirect URLs* holds only `https://<live domain>/auth/confirm**` (plus `http://localhost:3000/auth/confirm**`
  if you sign in locally). No wildcard domains.
- [ ] Supabase *Auth > Providers > Email*: "Email OTP Expiration" is 3600 seconds. The sign-in emails promise
  "expires in 1 hour", so the two must match.
- [ ] Supabase *Auth > Rate Limits*: once SMTP is on, set "Rate limit for sending emails" to what you expect at
  launch (for example 30 an hour) and leave the OTP limits at their defaults. The app also limits sign-in
  requests to 5 per 10 minutes per IP.
- [ ] Vercel *Settings > Environment Variables*: `ENABLE_DEV_PAGES` is **not** set in any environment. With it
  set, the dev preview pages (`/dev/...`) are served in production.
- [ ] Supabase *Advisors > Security Advisor*: run it. Until migration 0010 is run, expect one known warning:
  "Function search path mutable" for `touch_updated_at` and `profiles_reset_uen_verification`; 0010 fixes it.
  Anything else, send it to me.

### Read-only audit of the live database (Phase 7)

Run these four in the Supabase *SQL Editor*. They only read, nothing changes. The expected result is under each.

```sql
-- 1. Tables in public without RLS.
select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
```
- [ ] Expected: no rows.

```sql
-- 2. Table and column grants to signed-out visitors (anon).
select table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'anon'
union all
select table_name || '.' || column_name, privilege_type from information_schema.column_privileges
where table_schema = 'public' and grantee = 'anon';
```
- [ ] Expected: no rows.

```sql
-- 3. Functions in public that visitors or contractors can call.
select p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
cross join (values ('anon'), ('authenticated')) r(rolname)
where n.nspname = 'public' and has_function_privilege(r.rolname, p.oid, 'execute')
order by 1, 2;
```
- [ ] Expected: only trigger functions, which cannot be called directly: `handle_new_user`,
  `profiles_reset_uen_verification`, `quotes_before_insert`, `quotes_default_customer_language`,
  `quotes_set_hold`, `quotes_set_warranty`, `touch_updated_at`. Never `rate_limit_hit`,
  `record_prospect_open`, `claim_digest`, `release_digest` or `reslot_quote`.

```sql
-- 4. Storage: policies on stored files, and whether each bucket is public.
select policyname, cmd, roles from pg_policies where schemaname = 'storage' and tablename = 'objects';
select id, public from storage.buckets;
```
- [ ] Expected: no policies that mention `payment-proofs` (Supabase may list its own defaults; send me anything
  you are unsure of), and `payment-proofs` with `public = false`.

## Smoke load test (Phase 8)

Run on 20 December 2026 against the live Supabase project, before migration 0010, with `scripts/smoke-load.ts`.
It used 20 fake contractors (`loadtest-…@example.invalid`, marked paid in the database only, no Stripe, no
email), each with 50 jobs created through their own login. The app was a local production build on a home
connection, so the times include that connection; Vercel in the same region as Supabase should be faster.

| What | Result |
| --- | --- |
| Creating 1,000 jobs, 20 contractors at once | 11.2 s in all; per job p50 166 ms, p95 400 ms |
| Dashboard queries, one contractor at a time | p50 172 ms, p95 217 ms |
| Dashboard queries, all 20 contractors at once (3 rounds) | p50 313 ms, p95 794 ms |
| Customer page `/q/<id>`, 20 visitors at once for 30 s, timed to the last byte | 1,332 pages (44 a second), 0 errors; p50 487 ms, p95 581 ms |
| Two taps at once on "I got it, lock the slot", 20 jobs | each job changed exactly once |
| Cleanup | 20 accounts and 1,000 jobs deleted; left over: users 0, profiles 0, jobs 0, events 0 |

The script only runs when every profile is a load-test account or your `ADMIN_EMAIL` account (compared inside
the database; no email is read or printed). Your account is never read, changed or deleted, and every row a
measurement sees is checked to belong to the fake accounts. Two things learned while running it: Supabase
limits sign-ins to about 30 per 5 minutes per IP, so wait 5 minutes between runs; and the cleanup now checks for
the Phase 9 ledger with a normal read (a HEAD request reports a missing table as success).

Remaining risks at this size: none seen. Not tested yet (can wait): 300 contractors x 100 jobs, Vercel cold
starts, and Resend under a real morning digest.

## Can wait until after launch

- Scale (Phase 8): the full 300 contractors x 100 jobs load test; Lighthouse tuning past 90; a capacity write-up.

- Security (Phase 7): a strict script Content-Security-Policy with per-request nonces; rate limits on contractor
  actions; CAPTCHA on sign-in; moving contractor quote updates into server-only functions so the Supabase API
  cannot skip the app's status steps (own jobs only); revisit the rate limiter failing open if abuse shows up.
- Identity (Phase 9): an /admin screen for the support script; flags for several accounts from one IP in 24 hours;
  team seats (two staff at one company cannot have separate logins yet). Known limit: someone with a different
  email, phone number and UEN is a different business to us.

- Contractor emails in Chinese, Malay and Tamil (the app language is already saved per contractor).
