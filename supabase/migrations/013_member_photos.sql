-- ============================================================
-- 013: Member photos — anti-forgery
-- Members can carry a photo. It appears on the membership card
-- AND on the public verification page, so a checker can compare
-- the person presenting the card against the official record.
-- A copied QR is useless when the face doesn't match.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

-- 1) Photo column on members
alter table public.members
  add column if not exists photo_url text;

-- 2) verify_membership now also returns the photo.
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
  photo_url text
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
  select true, m.full_name, m.registration_number, m.membership_id, m.payment_date, m.status, m.photo_url
  from public.members m
  where m.membership_id = v_membership_id;
end;
$$;

grant execute on function public.verify_membership(text) to anon, authenticated;

-- 3) register_member now accepts the photo (new signature)
create or replace function public.register_member(
  p_prefix text,
  p_full_name text,
  p_registration_number text,
  p_email text,
  p_phone_number text,
  p_payment_date date,
  p_membership_year integer,
  p_status text,
  p_photo_url text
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
    payment_date, membership_year, status, photo_url
  )
  values (
    v_membership_id, p_full_name, p_registration_number, p_email, p_phone_number,
    p_payment_date, p_membership_year, p_status, p_photo_url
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

grant execute on function public.register_member(text, text, text, text, text, date, integer, text, text)
  to authenticated;

-- 4) Storage bucket for member photos
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

create policy "photos_public_read" on storage.objects
  for select using (bucket_id = 'photos');
create policy "photos_auth_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'photos');
create policy "photos_auth_update" on storage.objects
  for update to authenticated using (bucket_id = 'photos');
create policy "photos_auth_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'photos');
