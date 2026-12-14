-- QuoteLock SG: Stage 3 (growth). Run once in the Supabase SQL editor AFTER 0001_init.sql.
-- Safe to re-run. Adds: demo-open tracking for prospects, once-per-user analytics events, and
-- signup attribution (referral code and prospect id) inside the existing signup trigger.

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- events: "first X" events are recorded at most once per user, so the funnel counts people.
-- Inserts that hit this index fail with 23505, which the server ignores on purpose.
-- ---------------------------------------------------------------------------
create unique index if not exists events_once_per_user_idx
  on public.events (type, user_id)
  where user_id is not null and type in ('signup', 'first_quote_sent', 'first_deposit_confirmed', 'upgrade');

create index if not exists prospects_created_idx on public.prospects (created_at desc);

-- ---------------------------------------------------------------------------
-- A prospect opened their personalised demo (/try?p=<id>). Server only (service role).
-- ---------------------------------------------------------------------------
create or replace function public.record_prospect_open(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.prospects
     set first_opened_at = coalesce(first_opened_at, now()),
         open_count = open_count + 1
   where id = p_id;
  if not found then
    return false;
  end if;
  insert into public.events (type, prospect_id) values ('demo_opened', p_id);
  return true;
end;
$$;

revoke all on function public.record_prospect_open(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Signup trigger, now with attribution. The login form passes { ref, prospect_id } as Supabase
-- user metadata, which is only stored when the account is first created. Both values come from
-- the browser, so they are validated here, and nothing in this block can ever block a signup.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  ref_code text := lower(coalesce(meta ->> 'ref', ''));
  prospect_text text := lower(coalesce(meta ->> 'prospect_id', ''));
  referrer uuid;
  matched_prospect uuid;
begin
  begin
    insert into public.profiles (id, email, referral_code)
    values (new.id, new.email, lower(substr(replace(new.id::text, '-', ''), 1, 10)))
    on conflict (id) do nothing;
  exception when unique_violation then
    -- Two user ids sharing their first 10 hex digits: fall back to a random code.
    insert into public.profiles (id, email, referral_code)
    values (new.id, new.email, substr(md5(random()::text || new.id::text), 1, 10))
    on conflict (id) do nothing;
  end;

  begin
    if ref_code ~ '^[0-9a-f]{10}$' then
      select id into referrer from public.profiles where referral_code = ref_code and id <> new.id;
      if referrer is not null then
        update public.profiles set referred_by = referrer where id = new.id and referred_by is null;
      end if;
    end if;

    if prospect_text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      update public.prospects
         set signed_up = true, signed_up_user_id = new.id
       where id = prospect_text::uuid and signed_up = false
      returning id into matched_prospect;
    end if;

    insert into public.events (type, user_id, prospect_id)
    values ('signup', new.id, matched_prospect)
    on conflict do nothing;
  exception when others then
    raise warning 'handle_new_user attribution skipped: %', sqlerrm;
  end;

  return new;
end;
$$;
