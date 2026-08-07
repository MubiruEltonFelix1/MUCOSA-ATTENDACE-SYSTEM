-- ============================================================
-- 003: Allow administrators to upsert settings
-- The settings save flow uses INSERT ... ON CONFLICT (upsert),
-- which Row Level Security blocks unless an INSERT policy exists
-- — even when the row is already present. This also covers the
-- case where the 001 seed row was never created.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

drop policy if exists "settings_insert" on public.settings;

create policy "settings_insert" on public.settings
  for insert to authenticated
  with check (true);

-- Ensure the single settings row exists (idempotent).
insert into public.settings (id, association_name)
values (1, 'Computing Association')
on conflict (id) do nothing;
