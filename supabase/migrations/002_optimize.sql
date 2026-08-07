-- ============================================================
-- 002: Optimize member registration
-- Adds register_member(), a single-round-trip RPC that checks
-- registration-number uniqueness, allocates the membership ID
-- and inserts the member — so saving a member costs ONE
-- network round trip instead of three.
-- Run this in the Supabase SQL Editor after 001_init.sql.
-- ============================================================

create or replace function public.register_member(
  p_full_name text,
  p_registration_number text,
  p_email text,
  p_phone_number text,
  p_payment_date date,
  p_membership_year integer,
  p_status text
)
returns setof public.members
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
  v_membership_id text;
  v_member public.members;
begin
  -- Friendly uniqueness check (case-insensitive, like the old pre-check).
  if exists (
    select 1 from public.members
    where lower(registration_number) = lower(p_registration_number)
  ) then
    raise exception 'A member with this registration number already exists.'
      using errcode = 'P0001';
  end if;

  -- Atomically allocate the next per-year sequence number.
  insert into public.membership_counters (year, last_number)
  values (p_membership_year, 1)
  on conflict (year) do update
    set last_number = public.membership_counters.last_number + 1
  returning last_number into v_next;

  v_membership_id := 'COMP-' || p_membership_year || '-' || lpad(v_next::text, 4, '0');

  insert into public.members (
    membership_id, full_name, registration_number, email, phone_number,
    payment_date, membership_year, status
  )
  values (
    v_membership_id, p_full_name, p_registration_number, p_email, p_phone_number,
    p_payment_date, p_membership_year, p_status
  )
  returning * into v_member;

  return next v_member;
  return;

exception
  when unique_violation then
    -- A concurrent insert won the race on the registration number.
    raise exception 'A member with this registration number already exists.'
      using errcode = 'P0001';
end;
$$;

grant execute on function public.register_member(text, text, text, text, date, integer, text)
  to authenticated;
