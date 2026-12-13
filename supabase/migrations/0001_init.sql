-- QuoteLock SG: initial schema
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run once on a fresh project.
-- Every table has Row Level Security enabled. Customer-facing (public) reads and writes never use
-- these policies: they go through server code with the service role key, which returns only
-- whitelisted fields (see lib/db/public-quotes.ts).

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- profiles: one row per contractor (auth user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  company_name text,
  uen text,
  paynow_proxy_type text check (paynow_proxy_type in ('uen', 'mobile')),
  paynow_proxy_value text,
  business_whatsapp text check (business_whatsapp is null or business_whatsapp ~ '^65[3689][0-9]{7}$'),
  google_review_url text,
  default_warranty_days integer not null default 90 check (default_warranty_days between 0 and 3650),
  gst_registered boolean not null default false,
  gst_reg_no text,
  uen_verified boolean not null default false,
  uen_verified_name text,
  subscription_status text not null default 'free'
    check (subscription_status in ('free', 'active', 'trialing', 'past_due', 'canceled')),
  subscription_plan text,
  past_due_since timestamptz,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  free_jobs_used integer not null default 0,
  service_chips text[] not null default array[
    'Aircon Chemical Wash',
    'Aircon General Servicing',
    'Aircon Gas Top-up',
    'Aircon Install'
  ],
  next_invoice_no integer not null default 1,
  digest_enabled boolean not null default true,
  referral_code text unique,
  referred_by uuid references public.profiles (id) on delete set null,
  referral_credited boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: owner can read" on public.profiles
  for select to authenticated using (id = auth.uid());

create policy "profiles: owner can update" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Owners may only edit their own business settings, never billing, verification or counters.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (
  company_name, uen, paynow_proxy_type, paynow_proxy_value, business_whatsapp,
  google_review_url, default_warranty_days, gst_registered, gst_reg_no,
  service_chips, digest_enabled
) on public.profiles to authenticated;

-- A changed UEN is no longer verified. The server re-verifies it against ACRA after saving.
create or replace function public.profiles_reset_uen_verification()
returns trigger
language plpgsql
as $$
begin
  if new.uen is distinct from old.uen then
    new.uen_verified := false;
    new.uen_verified_name := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_reset_uen_verification on public.profiles;
create trigger profiles_reset_uen_verification
  before update on public.profiles
  for each row execute function public.profiles_reset_uen_verification();

-- Create a profile automatically when a user signs up via magic link.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, referral_code)
  values (
    new.id,
    new.email,
    lower(substr(replace(new.id::text, '-', ''), 1, 10))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- quotes
-- ---------------------------------------------------------------------------
create table if not exists public.quotes (
  -- Public, unguessable id (16 url-safe random chars, generated server-side).
  id text primary key check (char_length(id) >= 12 and id ~ '^[A-Za-z0-9_-]+$'),
  owner_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  customer_phone text not null check (customer_phone ~ '^65[3689][0-9]{7}$'),
  service_scope text not null check (char_length(service_scope) between 1 and 300),
  proposed_slot text not null check (char_length(proposed_slot) between 1 and 120),
  total_cents integer not null check (total_cents > 0 and total_cents <= 10000000),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'deposit_claimed', 'slot_locked', 'unpaid_balance', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz not null default now(),
  deposit_claimed_at timestamptz,
  deposit_confirmed_at timestamptz,
  balance_claimed_at timestamptz,
  job_done_at timestamptz,
  fully_paid_at timestamptz,
  warranty_expiry date,
  invoice_number text,
  last_chased_at timestamptz,
  chase_count integer not null default 0,
  constraint deposit_not_above_total check (deposit_cents <= total_cents)
);

create index if not exists quotes_owner_status_idx on public.quotes (owner_id, status, sent_at desc);

alter table public.quotes enable row level security;

create policy "quotes: owner can read" on public.quotes
  for select to authenticated using (owner_id = auth.uid());

create policy "quotes: owner can insert" on public.quotes
  for insert to authenticated with check (owner_id = auth.uid());

create policy "quotes: owner can update" on public.quotes
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

revoke all on public.quotes from anon, authenticated;
grant select on public.quotes to authenticated;
grant insert (
  id, owner_id, customer_name, customer_phone, service_scope, proposed_slot,
  total_cents, deposit_cents
) on public.quotes to authenticated;
grant update (
  status, updated_at, deposit_claimed_at, deposit_confirmed_at, balance_claimed_at,
  job_done_at, fully_paid_at, warranty_expiry, last_chased_at, chase_count, sent_at
) on public.quotes to authenticated;

-- Before insert: enforce the free plan limit, assign the invoice number, count the job.
create or replace function public.quotes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles%rowtype;
  paid boolean;
begin
  select * into p from public.profiles where id = new.owner_id for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  paid := p.subscription_status in ('active', 'trialing')
    or (p.subscription_status = 'past_due' and p.past_due_since > now() - interval '7 days');

  if not paid and p.free_jobs_used >= 10 then
    raise exception 'FREE_LIMIT_REACHED';
  end if;

  new.invoice_number := 'INV-' || lpad(p.next_invoice_no::text, 5, '0');
  new.status := 'pending';
  new.created_at := now();
  new.updated_at := now();
  new.sent_at := now();

  update public.profiles
     set next_invoice_no = next_invoice_no + 1,
         free_jobs_used = free_jobs_used + 1
   where id = new.owner_id;

  return new;
end;
$$;

drop trigger if exists quotes_before_insert on public.quotes;
create trigger quotes_before_insert
  before insert on public.quotes
  for each row execute function public.quotes_before_insert();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists quotes_touch_updated_at on public.quotes;
create trigger quotes_touch_updated_at
  before update on public.quotes
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- prospects (admin only: no policies, so only the service role can read or write)
-- ---------------------------------------------------------------------------
create table if not exists public.prospects (
  id uuid primary key default gen_random_uuid(),
  company text not null,
  uen text,
  phone text,
  email text,
  review_url text,
  trade text,
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  first_opened_at timestamptz,
  open_count integer not null default 0,
  signed_up boolean not null default false,
  signed_up_user_id uuid references public.profiles (id) on delete set null
);

alter table public.prospects enable row level security;
revoke all on public.prospects from anon, authenticated;

-- ---------------------------------------------------------------------------
-- events (light analytics; written by the server only)
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  prospect_id uuid references public.prospects (id) on delete set null,
  quote_id text references public.quotes (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists events_type_idx on public.events (type, created_at);

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- rate limiting for public customer actions (fixed window, per key)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Returns true if the request is allowed, false if the limit is exceeded.
create or replace function public.rate_limit_hit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into public.rate_limits (key, window_start, hits)
  values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;

  -- Opportunistic cleanup of old windows.
  delete from public.rate_limits where window_start < now() - interval '1 day';

  return n <= p_limit;
end;
$$;

revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
