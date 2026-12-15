-- Morning digest: at most one per contractor per Singapore day. Run once in the Supabase SQL editor
-- AFTER 0001_init.sql and 0002_stage3.sql. Safe to re-run.
--
-- profiles.last_digest_on is the Singapore calendar date of the last digest sent. The cron claims
-- the day with a compare-and-set (claim_digest) BEFORE sending, so two runs on the same day, even
-- at the same moment, can never both send. If the send genuinely fails, the cron gives the claim
-- back (release_digest) so a later run that day can retry. The Resend idempotency key stays as a
-- second guard.
--
-- Contractors cannot write this column: it is not in the profiles column grant (0001_init.sql),
-- so it is read-only to them, like the billing columns. Only the service role calls the functions.

set check_function_bodies = off;

alter table public.profiles add column if not exists last_digest_on date;

-- Claim today's digest for one contractor. True if this call claimed it, false if a digest was
-- already claimed for p_day (or a later day), or the profile does not exist.
create or replace function public.claim_digest(p_id uuid, p_day date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set last_digest_on = p_day
   where id = p_id
     and (last_digest_on is null or last_digest_on < p_day);
  return found;
end;
$$;

-- Give back a claim after a genuine send failure, restoring the previous date. Only undoes a claim
-- for p_day, so it can never clear a newer day's claim.
create or replace function public.release_digest(p_id uuid, p_day date, p_previous date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set last_digest_on = p_previous
   where id = p_id
     and last_digest_on = p_day;
  return found;
end;
$$;

revoke all on function public.claim_digest(uuid, date) from public, anon, authenticated;
revoke all on function public.release_digest(uuid, date, date) from public, anon, authenticated;
grant execute on function public.claim_digest(uuid, date) to service_role;
grant execute on function public.release_digest(uuid, date, date) to service_role;
