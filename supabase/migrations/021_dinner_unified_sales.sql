begin;
alter table public.dinner_tickets add column sale_request_id uuid unique,
 add column sale_fingerprint text,
 add column transaction_reference text,
 add column physical_collected_at timestamptz,
 add column physical_collected_by uuid references public.admins(id);
create unique index dinner_transaction_reference_unique on public.dinner_tickets(event_year,transaction_reference) where transaction_reference is not null;
-- One database transaction for payment record, receipt, inventory assignment, and guest admissions.
create function public.dinner_sell(p_request uuid,p_type text,p_payer_name text,p_payer_email text,p_payer_phone text,p_method text,p_transaction text,p_guests jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.dinner_require_admin(true);
 r public.receipts%rowtype;
 t public.dinner_tickets%rowtype;
 price numeric;
 prefix text;
 serial text;
 txn text;
 fingerprint text;
 ticket uuid;
begin
 if p_request is null or p_type is null or p_type not in ('single','couple','lecturer','table') then raise exception 'Invalid sale request.'; end if;
 if coalesce(length(trim(p_payer_name)),0) not between 2 and 120 or coalesce(length(trim(p_payer_email)),0) not between 5 and 254 or trim(p_payer_email) !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or coalesce(length(p_payer_phone),0)>24 then raise exception 'Enter a valid purchaser name and email.'; end if;
 if p_method is null or p_method not in ('cash','mobile_money','bank_transfer') then raise exception 'Choose the verified payment method.'; end if;
 if p_method<>'cash' then
  txn:=upper(regexp_replace(trim(p_transaction),'[[:space:]]+','','g'));
  if coalesce(length(txn),0) not between 3 and 100 then raise exception 'Enter a verified transaction reference.'; end if;
 end if;
 fingerprint:=md5(jsonb_build_object('type',p_type,'payer',trim(p_payer_name),'email',lower(trim(p_payer_email)),'phone',trim(p_payer_phone),'method',p_method,'transaction',txn,'guests',p_guests)::text);
 -- Acquire common event lock before assigning stock, creating receipt, and issuing.
 perform 1 from public.dinner_events where event_year=2027 for update;
 select * into t from public.dinner_tickets where sale_request_id=p_request;
 if found then
  if t.sale_fingerprint<>fingerprint or t.issued_by<>actor then raise exception 'This sale request is already associated with different details.'; end if;
  return t.id;
 end if;
 if txn is not null and exists(select 1 from public.dinner_tickets where event_year=2027 and transaction_reference=txn) then raise exception 'This payment reference already has a dinner ticket. Search issued tickets.'; end if;
 select case p_type when 'single' then 65000 when 'couple' then 120000 when 'lecturer' then 100000 else table_price_ugx end into price from public.dinner_events where event_year=2027;
 if price is null then raise exception 'The full-table price has not been confirmed.'; end if;
 select receipt_prefix into prefix from public.settings where id=1 and upper(currency)='UGX';
 if not found then raise exception 'Receipt currency must be UGX.'; end if;
 -- Preprinted numbers are allocated automatically; no extra number entry.
 select number into serial from public.dinner_print_numbers where event_year=2027 and ticket_type=p_type and ticket_id is null and voided_at is null order by created_at,number limit 1 for update;
 select * into strict r from public.register_receipt(prefix,null::uuid,trim(p_payer_name),lower(trim(p_payer_email)),nullif(trim(p_payer_phone),''),'MUCOSA Dinner 2027 - '||case p_type when 'single' then 'Single ticket' when 'couple' then 'Couple ticket' when 'lecturer' then 'Lecturer / VIP ticket' else 'Full table' end,price,p_method,(now() at time zone 'Africa/Kampala')::date,case when txn is not null then 'Payment reference: '||txn else null end);
 ticket:=public.dinner_issue_numbered(r.receipt_number,p_type,p_guests,serial);
 update public.dinner_tickets set sale_request_id=p_request,sale_fingerprint=fingerprint,transaction_reference=txn where id=ticket;
 insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(actor,'receipt.create','receipt',r.id::text,r.receipt_number||' (Dinner 2027)');
 return ticket;
end $$;
-- Collection is separate from admission; a repeat click cannot record a second handover.
create function public.dinner_collect_physical(p_ticket uuid) returns timestamptz language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.dinner_require_admin(true); t public.dinner_tickets%rowtype;
begin
 select * into t from public.dinner_tickets where id=p_ticket and revoked_at is null for update;
 if not found or t.print_number is null then raise exception 'Active numbered ticket not found.'; end if;
 if t.physical_collected_at is not null then raise exception 'This physical ticket has already been collected.'; end if;
 update public.dinner_tickets set physical_collected_at=now(),physical_collected_by=actor where id=t.id returning physical_collected_at into t.physical_collected_at;
 insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(actor,'dinner.physical_collected','dinner_ticket',t.id::text,t.print_number);
 return t.physical_collected_at;
end $$;
-- Payer email includes the official receipt document. Mark its email status atomically.
create or replace function public.dinner_email_result(p_ticket uuid,p_guest uuid,p_attempt uuid,p_sent boolean) returns void language plpgsql security definer set search_path='' as $$
declare receipt uuid;
begin
 perform public.dinner_require_admin(true);
 if p_guest is null then
  update public.dinner_tickets set booking_email_failed=not p_sent,booking_email_sent_at=case when p_sent then now() else booking_email_sent_at end where id=p_ticket and booking_email_attempt=p_attempt and booking_email_sent_at is null returning receipt_id into receipt;
  if p_sent and receipt is not null then update public.receipts set emailed_at=now() where id=receipt; end if;
 else
  update public.dinner_admissions set email_failed=not p_sent,email_sent_at=case when p_sent then now() else email_sent_at end where id=p_guest and ticket_id=p_ticket and email_attempt=p_attempt and email_sent_at is null;
 end if;
end $$;
revoke all on function public.dinner_sell(uuid,text,text,text,text,text,text,jsonb),public.dinner_collect_physical(uuid) from public,anon,authenticated;
grant execute on function public.dinner_sell(uuid,text,text,text,text,text,text,jsonb),public.dinner_collect_physical(uuid) to authenticated;
-- Existing receipt path retained for explicit recovery/exception workflow.
create function public.dinner_link_receipt(p_receipt text,p_type text,p_guests jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare serial text;
begin
 perform public.dinner_require_admin(true);
 perform 1 from public.dinner_events where event_year=2027 for update;
 select number into serial from public.dinner_print_numbers where event_year=2027 and ticket_type=p_type and ticket_id is null and voided_at is null order by created_at,number limit 1 for update;
 return public.dinner_issue_numbered(p_receipt,p_type,p_guests,serial);
end $$;
revoke all on function public.dinner_link_receipt(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.dinner_link_receipt(text,text,jsonb) to authenticated;
revoke execute on function public.dinner_issue_numbered(text,text,jsonb,text) from authenticated;

commit;
