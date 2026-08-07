-- ============================================================
-- 004: Testing helpers
-- reset_membership_counters() lets the Settings → Testing panel
-- reset per-year membership IDs back to 0001 after test data
-- is removed. membership_counters has RLS + revoked grants, so
-- this must go through a security-definer function.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

create or replace function public.reset_membership_counters()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.membership_counters;
end;
$$;

grant execute on function public.reset_membership_counters() to authenticated;
