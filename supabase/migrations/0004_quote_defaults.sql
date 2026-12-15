-- SlotLock SG: per-contractor quote defaults (redesign Phase 2). Run once in the Supabase SQL editor
-- AFTER 0001, 0002 and 0003. Safe to re-run.
--
-- Adds two settings the contractor can edit themselves:
--   deposit_percent  the default deposit as a percent of the price (30 by default; 0 = no deposit)
--   service_presets  the service chips on the quote form, each with a default price per unit in cents
--                    (0 = "price on quote"). Kept in step with DEFAULT_PRESETS in lib/presets.ts.
-- Nothing else changes: no RLS policy changes, and the only grant added is UPDATE on these two columns.
-- The old service_chips column is left as it is (no longer used by the app).

alter table public.profiles
  add column if not exists deposit_percent integer not null default 30
    check (deposit_percent between 0 and 100);

alter table public.profiles
  add column if not exists service_presets jsonb not null default '[
    {"name": "General service", "price_cents": 3000},
    {"name": "Chemical wash", "price_cents": 8000},
    {"name": "Chemical overhaul", "price_cents": 15000},
    {"name": "Gas top-up", "price_cents": 6000},
    {"name": "Installation", "price_cents": 0},
    {"name": "Troubleshooting", "price_cents": 5000}
  ]'::jsonb;

-- Shape guard: an array of 1 to 12 objects, each with a 1-40 character name and a price from 0 to
-- S$100,000 in whole cents. The app validates the same rules; this stops a contractor storing junk
-- through the raw API with their own token.
alter table public.profiles drop constraint if exists profiles_service_presets_shape;
alter table public.profiles add constraint profiles_service_presets_shape check (
  jsonb_typeof(service_presets) = 'array'
  and jsonb_array_length(service_presets) between 1 and 12
  and not jsonb_path_exists(
    service_presets,
    '$[*] ? (@.type() != "object"
             || !exists(@.name) || @.name.type() != "string" || !(@.name like_regex "^.{1,40}$")
             || !exists(@.price_cents) || @.price_cents.type() != "number"
             || @.price_cents < 0 || @.price_cents > 10000000 || @.price_cents != @.price_cents.floor())'
  )
);

grant update (deposit_percent, service_presets) on public.profiles to authenticated;
