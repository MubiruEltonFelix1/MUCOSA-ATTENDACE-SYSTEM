-- ============================================================
-- 012: Atomic test-data reset
-- reset_all_test_data() clears receipts, members, pending
-- deletion requests and BOTH numbering counters in one
-- transaction. RPC calls bypass PostgREST's "DELETE requires a
-- WHERE clause" guard entirely, so the Testing panel reset is
-- immune to that error.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

create or replace function public.reset_all_test_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.receipts;
  delete from public.members;
  delete from public.delete_requests;
  delete from public.membership_counters;
  delete from public.receipt_counters;
end;
$$;

grant execute on function public.reset_all_test_data() to authenticated;
