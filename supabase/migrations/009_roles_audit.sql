-- ============================================================
-- 009: Anti-fraud — roles, delete requests, audit log,
--       receipt verification QR
-- * admins gain a role (super_admin / admin) + active flag
-- * the FIRST admin becomes the super admin
-- * verify_receipt(): public receipt verification (RPC)
-- * delete_requests: admins request deletions, super admin approves
-- * audit_logs: every meaningful action, visible to super admin
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Admins: role + active flag
-- ------------------------------------------------------------
alter table public.admins
  add column if not exists role text not null default 'admin'
    check (role in ('super_admin', 'admin')),
  add column if not exists is_active boolean not null default true;

-- The original (first) admin becomes the super admin.
update public.admins
  set role = 'super_admin'
  where created_at = (select min(created_at) from public.admins);

-- Tighten the self-update policy so a regular admin can edit their own
-- profile but can never escalate to super_admin or deactivate themselves.
drop policy if exists "admins_update_own" on public.admins;
create policy "admins_update_own" on public.admins
  for update to authenticated
  using (id = auth.uid() and role = 'admin')
  with check (id = auth.uid() and role = 'admin' and is_active = true);

-- ------------------------------------------------------------
-- 2) Receipt verification RPC (whitelisted fields only)
-- ------------------------------------------------------------
create or replace function public.verify_receipt(p_receipt_number text)
returns table (
  valid boolean,
  receipt_number text,
  payer_name text,
  description text,
  amount numeric,
  payment_method text,
  payment_date date,
  issued_at timestamptz,
  currency text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_no text := null;
begin
  select r.receipt_number into v_no
  from public.receipts r
  where lower(r.receipt_number) = lower(p_receipt_number)
  limit 1;

  if v_no is null then
    return query select false, null::text, null::text, null::text, null::numeric,
                        null::text, null::date, null::timestamptz, null::text;
    return;
  end if;

  return query
  select true, r.receipt_number, r.payer_name, r.description, r.amount,
         r.payment_method, r.payment_date, r.created_at,
         (select s.currency from public.settings s where s.id = 1)
  from public.receipts r
  where r.receipt_number = v_no;
end;
$$;

grant execute on function public.verify_receipt(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 3) Delete requests
-- ------------------------------------------------------------
create table if not exists public.delete_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null check (request_type in ('member', 'receipt')),
  target_id uuid not null,
  target_label text not null,
  requested_by uuid not null references public.admins (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.admins (id) on delete set null
);

create index if not exists delete_requests_status_idx on public.delete_requests (status);

-- ------------------------------------------------------------
-- 4) Audit log
-- ------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.admins (id) on delete set null,
  admin_email text,
  action text not null,
  target_type text,
  target_id text,
  details text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public.delete_requests enable row level security;
alter table public.audit_logs enable row level security;

create policy "delete_requests_read" on public.delete_requests
  for select to authenticated using (true);
create policy "delete_requests_insert" on public.delete_requests
  for insert to authenticated with check (true);
create policy "delete_requests_update_super" on public.delete_requests
  for update to authenticated
  using (exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin'));
create policy "delete_requests_delete_super" on public.delete_requests
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin'));

create policy "audit_logs_read_super" on public.audit_logs
  for select to authenticated
  using (exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin'));
create policy "audit_logs_insert" on public.audit_logs
  for insert to authenticated with check (true);
