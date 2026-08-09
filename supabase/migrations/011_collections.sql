-- ============================================================
-- 011: Collections / revenue report RPCs
-- Aggregates over receipts (amounts, payment dates) for the
-- Collections page — reconciliation for the finance secretary.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

-- Totals: all time, this calendar month, this calendar year + count
create or replace function public.collection_stats()
returns table (
  total_amount numeric,
  month_amount numeric,
  year_amount numeric,
  receipt_count bigint
)
language sql
security definer
set search_path = public
as $$
select
  coalesce(sum(amount), 0) as total_amount,
  coalesce(sum(amount) filter (where payment_date >= date_trunc('month', current_date)::date), 0) as month_amount,
  coalesce(sum(amount) filter (where extract(year from payment_date) = extract(year from current_date)), 0) as year_amount,
  count(*) as receipt_count
from public.receipts;
$$;

-- Breakdown by payment method
create or replace function public.collections_by_method()
returns table (payment_method text, receipt_count bigint, total_amount numeric)
language sql
security definer
set search_path = public
as $$
select payment_method, count(*), sum(amount)
from public.receipts
group by payment_method
order by sum(amount) desc;
$$;

-- Monthly collections, last 12 months (zero-filled, by payment date)
create or replace function public.monthly_collections()
returns table (month text, total numeric)
language sql
security definer
set search_path = public
as $$
select to_char(d, 'YYYY-MM') as month, coalesce(sum(r.amount), 0) as total
from generate_series(
  date_trunc('month', current_date) - interval '11 months',
  date_trunc('month', current_date),
  interval '1 month'
) as d
left join public.receipts r on date_trunc('month', r.payment_date) = d
group by 1
order by 1;
$$;

grant execute on function public.collection_stats() to authenticated;
grant execute on function public.collections_by_method() to authenticated;
grant execute on function public.monthly_collections() to authenticated;
