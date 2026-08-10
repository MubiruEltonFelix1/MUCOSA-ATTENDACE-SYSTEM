-- ============================================================
-- 012: Atomic test-data reset
-- reset_all_test_data() clears receipts, members, email history,
-- pending deletion requests and BOTH numbering counters in one
-- transaction — using TRUNCATE, not DELETE, so no "DELETE
-- requires a WHERE clause" guard can ever interfere.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

create or replace function public.reset_all_test_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  truncate table
    public.receipts,
    public.members,
    public.email_history,
    public.delete_requests,
    public.membership_counters,
    public.receipt_counters;
end;
$$;

grant execute on function public.reset_all_test_data() to authenticated;
