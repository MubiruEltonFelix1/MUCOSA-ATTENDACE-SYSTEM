-- ============================================================
-- 014: Card verification codes — anti-forgery
-- Every member gets a unique 6-character code printed on the
-- card AND shown on the verification page. The code is NOT part
-- of the QR, so copying a QR alone no longer produces a card
-- that "verifies" — the printed code must match the screen.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

-- 1) Code column (hex chars — no ambiguous 0/O, 1/I)
alter table public.members
  add column if not exists verify_code text;

-- Backfill existing members
update public.members
set verify_code = upper(substr(md5(random()::text || id::text), 1, 6))
where verify_code is null;

-- 2) verify_membership now also returns the code.
-- NOTE: create or replace cannot change a function's return type, so the
-- old 6-column version must be dropped first.
drop function if exists public.verify_membership(text);

create or replace function public.verify_membership(p_membership_id text)
returns table (
  valid boolean,
  full_name text,
  registration_number text,
  membership_id text,
  payment_date date,
  status text,
  verify_code text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_membership_id text := null;
begin
  select m.membership_id into v_membership_id
  from public.members m
  where lower(m.membership_id) = lower(p_membership_id)
  limit 1;

  if v_membership_id is null then
    return query select false, null::text, null::text, null::text, null::date, null::text, null::text;
    return;
  end if;

  return query
  select true, m.full_name, m.registration_number, m.membership_id, m.payment_date, m.status, m.verify_code
  from public.members m
  where m.membership_id = v_membership_id;
end;
$$;

grant execute on function public.verify_membership(text) to anon, authenticated;

-- 3) register_member generates a code atomically (same signature)
create or replace function public.register_member(
  p_prefix text,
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
  v_prefix text := coalesce(nullif(p_prefix, ''), 'COMP');
  v_next integer;
  v_membership_id text;
  v_member public.members;
begin
  if exists (
    select 1 from public.members
    where lower(registration_number) = lower(p_registration_number)
  ) then
    raise exception 'A member with this registration number already exists.'
      using errcode = 'P0001';
  end if;

  insert into public.membership_counters (year, last_number)
  values (p_membership_year, 1)
  on conflict (year) do update
    set last_number = public.membership_counters.last_number + 1
  returning last_number into v_next;

  v_membership_id := v_prefix || '-' || p_membership_year || '-' || lpad(v_next::text, 4, '0');

  insert into public.members (
    membership_id, full_name, registration_number, email, phone_number,
    payment_date, membership_year, status, verify_code
  )
  values (
    v_membership_id, p_full_name, p_registration_number, p_email, p_phone_number,
    p_payment_date, p_membership_year, p_status,
    upper(substr(md5(random()::text || v_membership_id), 1, 6))
  )
  returning * into v_member;

  return next v_member;
  return;

exception
  when unique_violation then
    raise exception 'A member with this registration number already exists.'
      using errcode = 'P0001';
end;
$$;

grant execute on function public.register_member(text, text, text, text, text, date, integer, text)
  to authenticated;
