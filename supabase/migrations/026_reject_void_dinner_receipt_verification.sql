-- Void test receipts must fail the public verification lookup as well as staff reports.
begin;
create or replace function public.verify_receipt(p_receipt_number text)
returns table(valid boolean, receipt_number text, payer_name text, description text, amount numeric, payment_method text, payment_date date, issued_at timestamptz, currency text)
language plpgsql security definer set search_path='' as $$
declare v_no text;
begin
 select r.receipt_number into v_no from public.receipts r where lower(r.receipt_number)=lower(p_receipt_number) and r.dinner_test_voided_at is null limit 1;
 if v_no is null then return query select false,null::text,null::text,null::text,null::numeric,null::text,null::date,null::timestamptz,null::text;return;end if;
 return query select true,r.receipt_number,r.payer_name,r.description,r.amount,r.payment_method,r.payment_date,r.created_at,(select s.currency from public.settings s where s.id=1) from public.receipts r where r.receipt_number=v_no and r.dinner_test_voided_at is null;
end $$;
commit;
