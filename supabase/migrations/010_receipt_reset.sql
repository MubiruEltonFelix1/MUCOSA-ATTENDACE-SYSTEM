-- ============================================================
-- 010: Reset receipt counters (for the Settings → Testing panel)
-- resetAllTestData now clears members AND receipts; this RPC lets
-- it also restart receipt numbering at 0001.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

create or replace function public.reset_receipt_counters()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.receipt_counters;
end;
$$;

grant execute on function public.reset_receipt_counters() to authenticated;
