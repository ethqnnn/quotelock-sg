-- SlotLock SG: Step D. Payment screenshots, the 24-hour hold, and moving a slot from the customer page.
-- Run once in the Supabase SQL editor AFTER 0001 to 0006. Safe to re-run.
--
-- 1. Payment screenshots
--    A private Storage bucket "payment-proofs" (5 MB, jpg/png/webp). No Storage policies are added, so
--    no browser can read or write it: only the server (service role) uploads, after re-encoding the
--    image to strip EXIF and location, and the contractor sees it through a short-lived signed URL
--    made by the server after checking they own the quote.
--    quotes.proof_path         the latest screenshot's path in the bucket (a re-upload replaces it)
--    quotes.proof_uploaded_at  when it was uploaded; "proof sent" is derived from this, not a status
--    quotes.proof_count        uploads so far, at most 3 per quote
--    The daily cron deletes files 90 days after upload and clears proof_path (proof_uploaded_at stays,
--    so the history still says a screenshot was sent). Deleting the file goes through the Storage API,
--    not SQL, so there is nothing for the cleanup here except an index.
--
-- 2. The 24-hour hold
--    quotes.hold_until = when the quote was sent + 24 hours, set on insert. Checked on read: a pending
--    quote whose hold has passed shows its slot as open on the board and stays in the quote list.
--    Existing quotes keep hold_until empty, which means "held, no end" (today's behaviour).
--
-- 3. Moving the slot (reslot)
--    public.reslot_quote(...) is SECURITY DEFINER and executable only by service_role: the server
--    calls it from the customer page's action, with the quote id from the customer link. It locks
--    the quote, allows at most 3 moves, only while pending or deposit_claimed, only to a future
--    slot within 60 days that is free for that contractor, keeps the previous slot for Home's
--    "Mrs Tan moved to Sat 19 Dec, 9am – 12pm", and resets hold_until to 24 hours from the move.
--
-- RLS: no policy changes. Grants added: UPDATE (hold_until) for authenticated, so "Not received"
-- can give the customer a fresh 24 hours. The owner can already read every quotes column.

-- ---------------------------------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------------------------------
alter table public.quotes add column if not exists proof_path text;
alter table public.quotes add column if not exists proof_uploaded_at timestamptz;
alter table public.quotes add column if not exists proof_count integer not null default 0;
alter table public.quotes add column if not exists hold_until timestamptz;
alter table public.quotes add column if not exists prev_slot_date date;
alter table public.quotes add column if not exists prev_slot_window text;
alter table public.quotes add column if not exists prev_proposed_slot text;
alter table public.quotes add column if not exists moved_at timestamptz;
alter table public.quotes add column if not exists move_count integer not null default 0;

alter table public.quotes drop constraint if exists quotes_proof_count_valid;
alter table public.quotes add constraint quotes_proof_count_valid check (proof_count between 0 and 3);

alter table public.quotes drop constraint if exists quotes_proof_path_valid;
alter table public.quotes add constraint quotes_proof_path_valid
  check (proof_path is null or (char_length(proof_path) <= 200 and proof_path ~ '^[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$'));

alter table public.quotes drop constraint if exists quotes_move_count_valid;
alter table public.quotes add constraint quotes_move_count_valid check (move_count between 0 and 3);

alter table public.quotes drop constraint if exists quotes_prev_slot_window_valid;
alter table public.quotes add constraint quotes_prev_slot_window_valid
  check (prev_slot_window is null or prev_slot_window in ('am', 'pm', 'eve'));

alter table public.quotes drop constraint if exists quotes_prev_slot_pair;
alter table public.quotes add constraint quotes_prev_slot_pair
  check ((prev_slot_date is null) = (prev_slot_window is null));

-- The cron's 90-day cleanup reads only quotes that still have a file.
create index if not exists quotes_proof_cleanup_idx on public.quotes (proof_uploaded_at)
  where proof_path is not null;

-- ---------------------------------------------------------------------------------------------------
-- Hold: 24 hours from sending, set by the database so the app cannot choose it.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.quotes_set_hold()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.hold_until := now() + interval '24 hours';
  return new;
end;
$$;

drop trigger if exists quotes_set_hold on public.quotes;
create trigger quotes_set_hold
  before insert on public.quotes
  for each row execute function public.quotes_set_hold();

grant update (hold_until) on public.quotes to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Reslot: called only by the server (service role) from the customer page.
-- Errors are raised as RESLOT_* codes the server maps to messages.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.reslot_quote(
  p_quote_id text,
  p_date date,
  p_window text,
  p_proposed_slot text
)
returns public.quotes
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.quotes%rowtype;
  starts_at timestamptz;
  today_sg date := (now() at time zone 'Asia/Singapore')::date;
begin
  if p_window is null or p_window not in ('am', 'pm', 'eve') then
    raise exception 'RESLOT_BAD_SLOT';
  end if;
  if p_date is null or p_date > today_sg + 60 then
    raise exception 'RESLOT_BAD_SLOT';
  end if;
  if p_proposed_slot is null or char_length(p_proposed_slot) not between 1 and 120 then
    raise exception 'RESLOT_BAD_SLOT';
  end if;

  -- The window's start, Singapore time: am 9:00, pm 12:00, eve 15:00.
  starts_at := (p_date + case p_window when 'am' then time '09:00' when 'pm' then time '12:00' else time '15:00' end)
    at time zone 'Asia/Singapore';
  if starts_at <= now() then
    raise exception 'RESLOT_PAST';
  end if;

  select * into q from public.quotes where id = p_quote_id for update;
  if not found then
    raise exception 'RESLOT_NOT_FOUND';
  end if;
  if q.status not in ('pending', 'deposit_claimed') then
    raise exception 'RESLOT_NOT_ALLOWED';
  end if;
  if q.move_count >= 3 then
    raise exception 'RESLOT_LIMIT';
  end if;
  if q.slot_date = p_date and q.slot_window = p_window then
    raise exception 'RESLOT_SAME';
  end if;

  -- One move at a time per contractor, so two customers cannot take the same free slot together.
  perform 1 from public.profiles where id = q.owner_id for update;

  -- Free = no other quote of this contractor holds or has locked it. A pending quote whose hold has
  -- passed does not count; one with no hold_until (sent before 0007) still does.
  if exists (
    select 1 from public.quotes o
     where o.owner_id = q.owner_id
       and o.id <> q.id
       and o.slot_date = p_date
       and o.slot_window = p_window
       and (
         o.status in ('deposit_claimed', 'slot_locked', 'unpaid_balance', 'completed')
         or (o.status = 'pending' and (o.hold_until is null or o.hold_until > now()))
       )
  ) then
    raise exception 'RESLOT_TAKEN';
  end if;

  update public.quotes
     set prev_slot_date = q.slot_date,
         prev_slot_window = q.slot_window,
         prev_proposed_slot = q.proposed_slot,
         slot_date = p_date,
         slot_window = p_window,
         proposed_slot = p_proposed_slot,
         moved_at = now(),
         move_count = q.move_count + 1,
         hold_until = now() + interval '24 hours',
         updated_at = now()
   where id = q.id
  returning * into q;

  return q;
end;
$$;

-- Functions are executable by PUBLIC by default: take that away, then allow the server only.
revoke all on function public.reslot_quote(text, date, text, text) from public, anon, authenticated;
grant execute on function public.reslot_quote(text, date, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------------
-- Storage bucket for payment screenshots. Private; no storage.objects policies, so only the
-- service role can read or write it.
-- ---------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
