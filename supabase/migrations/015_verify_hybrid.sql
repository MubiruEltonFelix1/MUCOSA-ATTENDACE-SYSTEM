-- ============================================================
-- 015: Hybrid QR verification — privacy fix
-- The full verify_membership() (name, reg number, payment date,
-- verify code) is now RESTRICTED to authenticated admins.
-- A new verify_membership_public() returns only valid/status for
-- anonymous scans, so sequential IDs can no longer be scraped
-- for member PII.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

-- Public-safe variant: no PII, just the verdict.
create or replace function public.verify_membership_public(p_membership_id text)
returns table (valid boolean, status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := null;
begin
  select m.membership_id into v_id
  from public.members m
  where lower(m.membership_id) = lower(p_membership_id)
  limit 1;

  if v_id is null then
    return query select false, null::text;
    return;
  end if;

  return query
  select true, m.status
  from public.members m
  where m.membership_id = v_id;
end;
$$;

grant execute on function public.verify_membership_public(text) to anon, authenticated;

-- Lock the full-detail function to authenticated admins only.
revoke execute on function public.verify_membership(text) from anon;
