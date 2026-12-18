-- SlotLock SG: Step E, repeat business. Run once in the Supabase SQL editor AFTER 0001 to 0008.
-- Safe to re-run.
--
-- Home shows "N customers are due for a service": customers (grouped by phone number) whose latest
-- completed job was more than 90 days ago and who have no open quote. Each has a "Remind" button that
-- opens WhatsApp with a prefilled message (no message is sent by SlotLock). After a reminder, that
-- customer is hidden for 30 days. To remember that, the app stamps the time on the customer's latest
-- completed quote:
--   quotes.service_reminded_at  when the contractor last tapped "Remind" for this customer (null = never).
-- The owner may set it on their own quotes only: the existing "quotes: owner can update" RLS policy
-- still applies, and the only grant added is UPDATE on this one column. No new table, no RLS change.

alter table public.quotes add column if not exists service_reminded_at timestamptz;

grant update (service_reminded_at) on public.quotes to authenticated;
