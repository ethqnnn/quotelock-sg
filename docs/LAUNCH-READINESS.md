# SlotLock SG: launch readiness

What must be true before cold outreach to contractors, and what can wait until after launch. Phase 8 adds
what was tested, the numbers and the remaining risks.

## Before cold outreach

- [ ] Review Terms and Privacy against PDPA and the real data flows, then remove the template notice.
  (The notice is in `components/ui/legal-page.tsx`. The legal text is unchanged since 15 December 2026, except
  that on 20 December 2026 the customer's button name in the Terms became "I've paid". It still uses the old
  status names "Slot Locked" and "Completed"; update those in the same review. Phase 9 will also add the
  hashed-identifier paragraph to the Privacy page.)

- [ ] Set Supabase *Auth > SMTP Settings* to Resend (README, Setup > Supabase, step 5). Supabase's built-in
  sender only delivers to the project team, so without this, contractors never get their sign-in link.
- [ ] Paste the two branded templates from `supabase/email-templates/` into Supabase (Magic Link and Confirm
  signup, with the subjects in README step 5), then sign in once with a fresh address to check the link.
- [ ] In Stripe, decide whether Stripe also emails customers about failed payment retries (Settings >
  Billing > Subscriptions and emails). SlotLock emails once, on the first failed attempt.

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
- [ ] Supabase *Advisors > Security Advisor*: run it. Expect one known warning until migration 0010 is run:
  "Function search path mutable" for `touch_updated_at` and `profiles_reset_uen_verification`. Anything else,
  send it to me.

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

## Can wait until after launch

- Security (Phase 7): a strict script Content-Security-Policy with per-request nonces; rate limits on contractor
  actions; CAPTCHA on sign-in; moving contractor quote updates into server-only functions so the Supabase API
  cannot skip the app's status steps (own jobs only); revisit the rate limiter failing open if abuse shows up.
- Migration 0010 (with the Phase 9 ledger): fixed `search_path` on `touch_updated_at` and
  `profiles_reset_uen_verification`.

- Contractor emails in Chinese, Malay and Tamil (the app language is already saved per contractor).
