-- ============================================================
-- 005: Receipts module
-- Standalone e-receipts for ANY payment (membership fees,
-- products, donations…). A member may be optionally linked.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  member_id uuid references public.members (id) on delete set null,
  payer_name text not null,
  payer_email text,
  payer_phone text,
  description text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  payment_method text not null default 'cash'
    check (payment_method in ('cash', 'mobile_money', 'bank_transfer', 'other')),
  payment_date date not null default current_date,
  notes text,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists receipts_member_id_idx on public.receipts (member_id);
create index if not exists receipts_created_at_idx on public.receipts (created_at desc);

-- ------------------------------------------------------------
-- Receipt number counters (per year)
-- ------------------------------------------------------------
create table if not exists public.receipt_counters (
  year integer primary key,
  last_number integer not null default 0
);

-- ------------------------------------------------------------
-- RPC: allocate receipt number + insert in one round trip
-- ------------------------------------------------------------
create or replace function public.register_receipt(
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
  v_next integer;
  v_receipt_no text;
  v_receipt public.receipts;
begin
  insert into public.receipt_counters (year, last_number)
  values (v_year, 1)
  on conflict (year) do update
    set last_number = public.receipt_counters.last_number + 1
  returning last_number into v_next;

  v_receipt_no := 'RCPT-' || v_year || '-' || lpad(v_next::text, 4, '0');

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

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public.receipts enable row level security;
alter table public.receipt_counters enable row level security;

create policy "receipts_read" on public.receipts
  for select to authenticated using (true);
create policy "receipts_insert" on public.receipts
  for insert to authenticated with check (true);
create policy "receipts_update" on public.receipts
  for update to authenticated using (true);
create policy "receipts_delete" on public.receipts
  for delete to authenticated using (true);

revoke all on public.receipt_counters from anon, authenticated;

grant execute on function public.register_receipt(uuid, text, text, text, text, numeric, text, date, text)
  to authenticated;
