-- SlotLock SG: Step E. Each quote keeps the warranty it was sent with. Run once in the Supabase SQL
-- editor AFTER 0001 to 0007. Safe to re-run.
--
-- Today the customer page, the warranty card and "Mark job done" all read the contractor's CURRENT
-- profiles.default_warranty_days. So changing the setting from 90 to 30 days would also change
-- quotes already sent, even finished jobs' cards. From now on:
--   quotes.warranty_days  days of warranty after the job, 0 = no warranty card (receipt only).
--                         Copied from profiles.default_warranty_days when the quote is sent, by the
--                         database (the app cannot choose it). Existing quotes get the contractor's
--                         current setting, which is what they show today.
-- Settings keeps one default (Off / 30 / 90 / 180 / Custom, 0 to 3650 days, as now).
-- No RLS changes and no new grants: the owner can already read every quotes column.

alter table public.quotes add column if not exists warranty_days integer;

update public.quotes q
   set warranty_days = p.default_warranty_days
  from public.profiles p
 where p.id = q.owner_id
   and q.warranty_days is null;

alter table public.quotes drop constraint if exists quotes_warranty_days_valid;
alter table public.quotes add constraint quotes_warranty_days_valid check (warranty_days between 0 and 3650);

create or replace function public.quotes_set_warranty()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  select default_warranty_days into new.warranty_days from public.profiles where id = new.owner_id;
  new.warranty_days := coalesce(new.warranty_days, 90);
  return new;
end;
$$;

drop trigger if exists quotes_set_warranty on public.quotes;
create trigger quotes_set_warranty
  before insert on public.quotes
  for each row execute function public.quotes_set_warranty();

-- After the backfill and with the trigger in place, every quote has a value.
alter table public.quotes alter column warranty_days set not null;
