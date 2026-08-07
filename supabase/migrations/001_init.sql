-- ============================================================
-- Computing Association Membership Management System
-- Supabase initial migration
-- Run this in the Supabase SQL Editor (or via `supabase db push`)
-- ============================================================

-- ------------------------------------------------------------
-- Admins (one row per administrator; id links to auth.users)
-- ------------------------------------------------------------
create table if not exists public.admins (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null unique,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Settings (single-row table)
-- ------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  association_name text not null default 'Computing Association',
  logo_url text,
  membership_fee numeric(12, 2) not null default 0,
  email_signature text,
  card_template text not null default 'modern' check (card_template in ('modern', 'classic')),
  accent_color text not null default '#2563eb',
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Members
-- ------------------------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  membership_id text not null unique,
  full_name text not null,
  registration_number text not null unique,
  email text not null,
  phone_number text not null,
  payment_date date not null,
  membership_year integer not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  card_generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists members_membership_id_idx on public.members (membership_id);
create index if not exists members_registration_number_idx on public.members (registration_number);
create index if not exists members_created_at_idx on public.members (created_at desc);
create index if not exists members_status_idx on public.members (status);

-- ------------------------------------------------------------
-- Email history
-- ------------------------------------------------------------
create table if not exists public.email_history (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  sent_at timestamptz not null default now(),
  status text not null check (status in ('sent', 'failed')),
  error text,
  created_at timestamptz not null default now()
);

create index if not exists email_history_member_id_idx on public.email_history (member_id);

-- ------------------------------------------------------------
-- Membership ID counters (per year)
-- ------------------------------------------------------------
create table if not exists public.membership_counters (
  year integer primary key,
  last_number integer not null default 0
);

-- ------------------------------------------------------------
-- RPC: atomically allocate the next membership number for a year
-- ------------------------------------------------------------
create or replace function public.next_membership_number(p_year integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  insert into public.membership_counters (year, last_number)
  values (p_year, 1)
  on conflict (year) do update set last_number = public.membership_counters.last_number + 1
  returning last_number into v_next;
  return v_next;
end;
$$;

-- ------------------------------------------------------------
-- RPC: public membership verification (whitelisted columns only)
-- ------------------------------------------------------------
create or replace function public.verify_membership(p_membership_id text)
returns table (
  valid boolean,
  full_name text,
  registration_number text,
  membership_id text,
  payment_date date,
  status text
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
    return query select false, null::text, null::text, null::text, null::date, null::text;
    return;
  end if;

  return query
  select true, m.full_name, m.registration_number, m.membership_id, m.payment_date, m.status
  from public.members m
  where m.membership_id = v_membership_id;
end;
$$;

-- ------------------------------------------------------------
-- RPC: dashboard / analytics stats
-- ------------------------------------------------------------
create or replace function public.membership_stats()
returns table (
  total bigint,
  added_today bigint,
  added_this_month bigint,
  cards_generated bigint,
  emails_sent bigint
)
language sql
security definer
set search_path = public
as $$
select
  (select count(*) from public.members),
  (select count(*) from public.members where created_at::date = current_date),
  (select count(*) from public.members where date_trunc('month', created_at) = date_trunc('month', now())),
  (select count(*) from public.members where card_generated_at is not null),
  (select count(*) from public.email_history where status = 'sent');
$$;

-- ------------------------------------------------------------
-- RPC: new members per month (last 12 months, zero-filled)
-- ------------------------------------------------------------
create or replace function public.monthly_registrations()
returns table (month text, count bigint)
language sql
security definer
set search_path = public
as $$
select to_char(d, 'YYYY-MM') as month, count(m.id)::bigint as count
from generate_series(
  date_trunc('month', now()) - interval '11 months',
  date_trunc('month', now()),
  interval '1 month'
) as d
left join public.members m on date_trunc('month', m.created_at) = d
group by 1
order by 1;
$$;

-- ------------------------------------------------------------
-- RPC: daily registrations (last 30 days, zero-filled)
-- ------------------------------------------------------------
create or replace function public.daily_registrations()
returns table (day date, count bigint)
language sql
security definer
set search_path = public
as $$
select d::date as day, count(m.id)::bigint as count
from generate_series(current_date - 29, current_date, interval '1 day') as d
left join public.members m on m.created_at::date = d::date
group by 1
order by 1;
$$;

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.settings enable row level security;
alter table public.members enable row level security;
alter table public.email_history enable row level security;
alter table public.membership_counters enable row level security;

-- Admins: authenticated users can list/read; update own profile
create policy "admins_read" on public.admins
  for select to authenticated using (true);
create policy "admins_update_own" on public.admins
  for update to authenticated using (id = auth.uid());

-- Settings: authenticated read / update
create policy "settings_read" on public.settings
  for select to authenticated using (true);
create policy "settings_update" on public.settings
  for update to authenticated using (true);

-- Members: authenticated full CRUD
create policy "members_read" on public.members
  for select to authenticated using (true);
create policy "members_insert" on public.members
  for insert to authenticated with check (true);
create policy "members_update" on public.members
  for update to authenticated using (true);
create policy "members_delete" on public.members
  for delete to authenticated using (true);

-- Email history: authenticated read / insert
create policy "email_history_read" on public.email_history
  for select to authenticated using (true);
create policy "email_history_insert" on public.email_history
  for insert to authenticated with check (true);

-- Membership counters: no direct table access; RPC only
revoke all on public.membership_counters from anon, authenticated;

-- ------------------------------------------------------------
-- Function grants
-- ------------------------------------------------------------
grant execute on function public.next_membership_number(integer) to authenticated;
grant execute on function public.verify_membership(text) to anon, authenticated;
grant execute on function public.membership_stats() to authenticated;
grant execute on function public.monthly_registrations() to authenticated;
grant execute on function public.daily_registrations() to authenticated;

-- ------------------------------------------------------------
-- Seed default settings row
-- ------------------------------------------------------------
insert into public.settings (id, association_name)
values (1, 'Computing Association')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- Storage bucket for the association logo
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do nothing;

create policy "logos_public_read" on storage.objects
  for select using (bucket_id = 'logos');
create policy "logos_auth_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'logos');
create policy "logos_auth_update" on storage.objects
  for update to authenticated using (bucket_id = 'logos');
create policy "logos_auth_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'logos');
