-- ============================================================
-- 008: Configurable ID & receipt prefixes
-- Lets each association choose its own prefixes instead of the
-- generic COMP- / RCPT-. New IDs/receipts use the setting;
-- existing records keep their old numbers.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

alter table public.settings
  add column if not exists membership_id_prefix text not null default 'COMP',
  add column if not exists receipt_prefix text not null default 'RCPT';

-- ------------------------------------------------------------
-- register_member with a prefix parameter (new signature)
-- ------------------------------------------------------------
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
    raise exception 'A member with this registration number already exists.'
      using errcode = 'P0001';
end;
$$;

grant execute on function public.register_member(text, text, text, text, text, date, integer, text)
  to authenticated;

-- ------------------------------------------------------------
-- register_receipt with a prefix parameter (new signature)
-- ------------------------------------------------------------
create or replace function public.register_receipt(
  p_prefix text,
  p_member_id uuid,
  p_payer_name text,
  p_payer_email text,
  p_payer_phone text,
  p_description text,
  p_amount numeric,
  p_payment_method text,
  p_payment_date date,
  p_notes text
)
returns setof public.receipts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer := extract(year from p_payment_date)::integer;
  v_prefix text := coalesce(nullif(p_prefix, ''), 'RCPT');
  v_next integer;
  v_receipt_no text;
  v_receipt public.receipts;
begin
  insert into public.receipt_counters (year, last_number)
  values (v_year, 1)
  on conflict (year) do update
    set last_number = public.receipt_counters.last_number + 1
  returning last_number into v_next;

  v_receipt_no := v_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');

  insert into public.receipts (
    receipt_number, member_id, payer_name, payer_email, payer_phone,
    description, amount, payment_method, payment_date, notes
  )
  values (
    v_receipt_no, p_member_id, p_payer_name, p_payer_email, p_payer_phone,
    p_description, p_amount, p_payment_method, p_payment_date, p_notes
  )
  returning * into v_receipt;

  return next v_receipt;
  return;
end;
$$;

grant execute on function public.register_receipt(text, uuid, text, text, text, text, numeric, text, date, text)
  to authenticated;
