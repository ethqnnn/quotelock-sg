-- 0010_identity_ledger.sql
--
-- Phase 8: indexes for paging through jobs and for deleting accounts.
-- Phase 9: the identity ledger (one business, one set of 10 free jobs), and the access changes it
--          needs: contractors can no longer write their PayNow, UEN or WhatsApp columns directly.
-- Also:    a fixed search_path on two older trigger functions (Supabase advisor warning), and a
--          past_due account with no past_due_since date now counts as not paid.
--
-- Release order: deploy the Phase 9 code first (it works with or without this migration), run this
-- file, then run scripts/identity-backfill.ts in the same sitting. Until the backfill has run, free
-- accounts that have not signed in or sent a quote since the deploy cannot send quotes.
--
-- Every statement can be run twice safely.

-- ---------------------------------------------------------------------------
-- 1. Indexes (Phase 8)
-- ---------------------------------------------------------------------------
-- The job list and the export page through a contractor's jobs newest first, by (sent_at, id).
create index if not exists quotes_owner_sent_idx
  on public.quotes (owner_id, sent_at desc, id desc);

-- Deleting an account sets these to null. Without an index, each deletion scans the whole table
-- (events once per deleted job).
create index if not exists events_user_idx
  on public.events (user_id) where user_id is not null;
create index if not exists events_quote_idx
  on public.events (quote_id) where quote_id is not null;
create index if not exists profiles_referred_by_idx
  on public.profiles (referred_by) where referred_by is not null;

-- ---------------------------------------------------------------------------
-- 2. search_path on two older trigger functions (Supabase advisor warning)
-- ---------------------------------------------------------------------------
alter function public.touch_updated_at() set search_path = public;
alter function public.profiles_reset_uen_verification() set search_path = public;

-- ---------------------------------------------------------------------------
-- 3. The identity ledger
-- ---------------------------------------------------------------------------
-- One row per identifier: HMAC-SHA256, with the server secret IDENTITY_HASH_SECRET, of
-- "kind:normalised value". Never the raw email, number or UEN.
--   email  the sign-up email (Gmail dots and +tags removed)
--   phone  the PayNow mobile and the business WhatsApp number (one kind: they match each other)
--   uen    the business UEN, only once it has passed the ACRA lookup (an unverified UEN is never here)
-- profile_id is the account holding it. When the account is deleted it becomes null and the row
-- stays, with its count: that is what stops "delete the account and start again".
create table if not exists public.identity_ledger (
  identity_hash text primary key check (identity_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('email', 'phone', 'uen')),
  free_jobs_used integer not null default 0 check (free_jobs_used >= 0),
  profile_id uuid references public.profiles (id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists identity_ledger_profile_idx
  on public.identity_ledger (profile_id) where profile_id is not null;

-- No policies and no grants: contractors and visitors cannot see or touch it at all. Only the
-- service role (server code) and the security definer functions below use it.
alter table public.identity_ledger enable row level security;
revoke all on public.identity_ledger from anon, authenticated;

-- The admin's own account (ADMIN_EMAIL) skips the ledger so it can be tested repeatedly. Set by
-- the server only: contractors get no insert or update grant on it (column grants are explicit).
alter table public.profiles add column if not exists identity_exempt boolean not null default false;

-- PayNow, UEN and WhatsApp are saved by the server after the ledger check, never directly by a
-- contractor's login. (They never had an insert grant; this removes the update grant.)
revoke update (uen, paynow_proxy_type, paynow_proxy_value, business_whatsapp)
  on public.profiles from authenticated;

-- Link an identifier to an account. Returns:
--   'linked'     the account holds it now; counts merged upward (never down)
--   'taken'      another active account holds it; nothing changed
--   'unverified' a UEN on an account whose UEN has not passed the ACRA lookup; nothing changed
--   'exempt'     the admin account; nothing changed
--   'no_profile' no such account
create or replace function public.link_identity(p_profile uuid, p_hash text, p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exempt boolean;
  v_uen_verified boolean;
  v_holder uuid;
  v_max integer;
begin
  -- Lock the account first, then the identifier (same order as quotes_before_insert): no deadlocks.
  select identity_exempt, uen_verified into v_exempt, v_uen_verified
    from public.profiles where id = p_profile for update;
  if not found then
    return 'no_profile';
  end if;
  if v_exempt then
    return 'exempt';
  end if;
  if p_kind = 'uen' and not v_uen_verified then
    return 'unverified';
  end if;

  insert into public.identity_ledger (identity_hash, kind, profile_id)
  values (p_hash, p_kind, p_profile)
  on conflict (identity_hash) do nothing;

  select profile_id into v_holder
    from public.identity_ledger where identity_hash = p_hash for update;
  if v_holder is not null and v_holder <> p_profile then
    return 'taken';
  end if;

  update public.identity_ledger
     set profile_id = p_profile, last_seen_at = now()
   where identity_hash = p_hash;

  -- Merge upward: the account and all its identifiers get the highest count among them.
  select greatest(p.free_jobs_used, coalesce(max(l.free_jobs_used), 0)) into v_max
    from public.profiles p
    left join public.identity_ledger l on l.profile_id = p.id
   where p.id = p_profile
   group by p.free_jobs_used;

  update public.profiles set free_jobs_used = v_max
   where id = p_profile and free_jobs_used < v_max;
  update public.identity_ledger set free_jobs_used = v_max
   where profile_id = p_profile and free_jobs_used < v_max;

  return 'linked';
end;
$$;

revoke all on function public.link_identity(uuid, text, text) from public, anon, authenticated;
grant execute on function public.link_identity(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. The free-plan trigger: ledger counts, and the past-due fix
-- ---------------------------------------------------------------------------
-- Same as in 0001, except:
--   (a) past_due with no past_due_since date counts as not paid;
--   (b) the used count is the highest of the account's own and its identifiers';
--   (c) a free account needs its sign-up email in the ledger (the app registers it at sign-in and
--       before each send; a login used directly against the API cannot skip it);
--   (d) every new quote raises the counts of the account's identifiers too.
-- The admin account (identity_exempt) keeps the old rules.
create or replace function public.quotes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles%rowtype;
  paid boolean;
  used integer;
begin
  select * into p from public.profiles where id = new.owner_id for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  paid := p.subscription_status in ('active', 'trialing')
    or (p.subscription_status = 'past_due'
        and coalesce(p.past_due_since > now() - interval '7 days', false));

  used := p.free_jobs_used;
  if not p.identity_exempt then
    select greatest(used, coalesce(max(l.free_jobs_used), 0)) into used
      from public.identity_ledger l
     where l.profile_id = p.id;

    if not paid and not exists (
      select 1 from public.identity_ledger l where l.profile_id = p.id and l.kind = 'email'
    ) then
      raise exception 'IDENTITY_NOT_READY';
    end if;
  end if;

  if not paid and used >= 10 then
    raise exception 'FREE_LIMIT_REACHED';
  end if;

  new.invoice_number := 'INV-' || lpad(p.next_invoice_no::text, 5, '0');
  new.status := 'pending';
  new.created_at := now();
  new.updated_at := now();
  new.sent_at := now();

  update public.profiles
     set next_invoice_no = next_invoice_no + 1,
         free_jobs_used = used + 1
   where id = new.owner_id;

  update public.identity_ledger
     set free_jobs_used = greatest(free_jobs_used, used + 1),
         last_seen_at = now()
   where profile_id = new.owner_id;

  return new;
end;
$$;
