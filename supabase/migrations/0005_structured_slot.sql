-- SlotLock SG: structured slot on each quote (design Step A). Run once in the Supabase SQL editor
-- AFTER 0001 to 0004. Safe to re-run.
--
-- Adds two nullable columns so the "This week" board can place a quote without reading free text:
--   slot_date    the day of the visit (Singapore calendar date)
--   slot_window  'am' = 9am to 12pm, 'pm' = 12pm to 3pm, 'eve' = 3pm to 6pm
-- Both are set together or both left empty. Old quotes keep only their free-text proposed_slot and
-- simply do not appear on the board; no backfill. Display text is built from these columns by the
-- app, never stored. proposed_slot stays as it is (still required) for the invoice, export and as a
-- fallback for "Other day" slots.
-- Nothing else changes: no RLS policy changes; the only grant added is INSERT on these two columns.

alter table public.quotes add column if not exists slot_date date;
alter table public.quotes add column if not exists slot_window text;

alter table public.quotes drop constraint if exists quotes_slot_window_valid;
alter table public.quotes add constraint quotes_slot_window_valid
  check (slot_window is null or slot_window in ('am', 'pm', 'eve'));

alter table public.quotes drop constraint if exists quotes_slot_pair;
alter table public.quotes add constraint quotes_slot_pair
  check ((slot_date is null) = (slot_window is null));

-- The board reads one owner's quotes for the next few days.
create index if not exists quotes_owner_slot_idx on public.quotes (owner_id, slot_date)
  where slot_date is not null;

grant insert (slot_date, slot_window) on public.quotes to authenticated;
