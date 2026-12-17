-- SlotLock SG: languages (design Step B). Run once in the Supabase SQL editor AFTER 0001 to 0005.
-- Safe to re-run.
--
-- Adds:
--   profiles.ui_language        the contractor's app language: 'en', 'zh', 'ms' or 'ta' (default 'en')
--   quotes.customer_language    the language of that quote's WhatsApp message and customer page.
--                               When the app does not send one, it is copied from the contractor's
--                               ui_language at the moment the quote is created (not a fixed 'en').
-- Existing quotes become 'en', which is what their customers already saw.
-- Nothing else changes: no RLS policy changes. Grants added: UPDATE (ui_language) on profiles and
-- INSERT (customer_language) on quotes. The language of a quote cannot be changed after it is sent.
-- The existing quotes_before_insert trigger (free plan limit, invoice number) is not touched.

alter table public.profiles
  add column if not exists ui_language text not null default 'en';
alter table public.profiles drop constraint if exists profiles_ui_language_valid;
alter table public.profiles add constraint profiles_ui_language_valid
  check (ui_language in ('en', 'zh', 'ms', 'ta'));

-- Added with a default so existing rows get 'en', then the default is dropped so that a quote created
-- without a language gets the contractor's language from the trigger below.
alter table public.quotes
  add column if not exists customer_language text not null default 'en';
alter table public.quotes alter column customer_language drop default;
alter table public.quotes drop constraint if exists quotes_customer_language_valid;
alter table public.quotes add constraint quotes_customer_language_valid
  check (customer_language in ('en', 'zh', 'ms', 'ta'));

-- Runs as the inserting user (security invoker): it only reads the owner's own profile row, which
-- RLS already lets them read.
create or replace function public.quotes_default_customer_language()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.customer_language is null then
    select p.ui_language into new.customer_language from public.profiles p where p.id = new.owner_id;
    new.customer_language := coalesce(new.customer_language, 'en');
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_default_customer_language on public.quotes;
create trigger quotes_default_customer_language
before insert on public.quotes
for each row execute function public.quotes_default_customer_language();

grant update (ui_language) on public.profiles to authenticated;
grant insert (customer_language) on public.quotes to authenticated;
