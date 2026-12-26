begin;
-- Print inventory is NOT a booking credential and cannot admit its bearer.
create table public.dinner_print_batches (
 id uuid primary key default gen_random_uuid(), event_year integer not null references public.dinner_events(event_year),
 ticket_type text not null check(ticket_type in ('single','couple','lecturer','table')),
 quantity integer not null check(quantity between 1 and 80), created_at timestamptz not null default now(),
 created_by uuid not null references public.admins(id)
);
create table public.dinner_print_numbers (
 number text primary key, batch_id uuid references public.dinner_print_batches(id),
 event_year integer not null references public.dinner_events(event_year),
 ticket_type text not null check(ticket_type in ('single','couple','lecturer','table')),
 ticket_id uuid unique references public.dinner_tickets(id), voided_at timestamptz, created_at timestamptz not null default now()
);
alter table public.dinner_print_batches enable row level security;
alter table public.dinner_print_numbers enable row level security;
revoke all on public.dinner_print_batches,public.dinner_print_numbers from public,anon,authenticated;
alter table public.dinner_tickets add column print_number text unique references public.dinner_print_numbers(number),
 add column booking_email_sent_at timestamptz, add column booking_email_attempt uuid,
 add column booking_email_attempt_at timestamptz, add column booking_email_failed boolean not null default false;
alter table public.dinner_admissions add column guest_email text,
 add column email_sent_at timestamptz, add column email_attempt uuid,
 add column email_attempt_at timestamptz, add column email_failed boolean not null default false;
create function mucosa_security.new_print_number(p_type text) returns text language sql volatile set search_path='' as $$
 select 'MD27-' || case p_type when 'single' then 'S' when 'couple' then 'C' when 'lecturer' then 'V' else 'T' end || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,20));
$$;
revoke all on function mucosa_security.new_print_number(text) from public,anon,authenticated;
create function public.dinner_print_batch(p_type text,p_quantity integer) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.dinner_require_admin(true); batch uuid; i integer;
begin
 if p_type is null or p_type not in ('single','couple','lecturer','table') or p_quantity is null or p_quantity not between 1 and 80 then raise exception 'Choose a ticket type and quantity of 1–80.'; end if;
 -- Serialize inventory generation per event; print stock cannot represent more than available capacity.
 perform 1 from public.dinner_events where event_year=2027 for update;
 if (select coalesce(sum(case ticket_type when 'table' then 8 when 'couple' then 2 else 1 end),0) from public.dinner_print_numbers where event_year=2027 and ticket_id is null and voided_at is null and (ticket_type='lecturer')=(p_type='lecturer'))
 + (select coalesce(sum(seat_count),0) from public.dinner_tickets where event_year=2027 and revoked_at is null and (ticket_type='lecturer')=(p_type='lecturer'))
 + p_quantity*(case p_type when 'table' then 8 when 'couple' then 2 else 1 end) >
 (select case when p_type='lecturer' then vip_capacity else guest_capacity end from public.dinner_events where event_year=2027) then raise exception 'Batch exceeds remaining admission capacity.'; end if;
 insert into public.dinner_print_batches(event_year,ticket_type,quantity,created_by) values(2027,p_type,p_quantity,actor) returning id into batch;
 for i in 1..p_quantity loop
  insert into public.dinner_print_numbers(number,batch_id,event_year,ticket_type) values(mucosa_security.new_print_number(p_type),batch,2027,p_type);
 end loop;
 insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(actor,'dinner.print_batch','dinner_print_batch',batch::text,p_type||': '||p_quantity::text);
 return batch;
end $$;
create function public.dinner_print_inventory() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.dinner_require_admin(true);
 return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'type',b.ticket_type,'quantity',b.quantity,'created_at',b.created_at,'numbers',(select jsonb_agg(jsonb_build_object('number',n.number,'status',case when n.voided_at is not null then 'void' when t.revoked_at is not null then 'revoked' when n.ticket_id is not null then 'issued' else 'unused' end) order by n.number) from public.dinner_print_numbers n left join public.dinner_tickets t on t.id=n.ticket_id where n.batch_id=b.id)) order by b.created_at desc) from public.dinner_print_batches b where b.event_year=2027),'[]'::jsonb);
end $$;
create function public.dinner_void_stock(p_batch uuid) returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.dinner_require_admin(true); total integer;
begin
 perform 1 from public.dinner_events where event_year=2027 for update;
 update public.dinner_print_numbers set voided_at=now() where batch_id=p_batch and event_year=2027 and ticket_id is null and voided_at is null;
 get diagnostics total=row_count;
 insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(actor,'dinner.void_stock','dinner_print_batch',p_batch::text,total::text);
 return total;
end $$;
-- Existing issue logic validates receipt, payment, identity, price and event capacity.
create function public.dinner_issue_numbered(p_receipt text,p_type text,p_guests jsonb,p_number text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.dinner_require_admin(true); ticket uuid; serial text; item jsonb; idx integer:=0;
begin
 if p_guests is null or jsonb_typeof(p_guests)<>'array' then raise exception 'Guest details required.'; end if;
 for item in select value from jsonb_array_elements(p_guests) loop
  if coalesce(length(trim(item->>'email')),0) not between 5 and 254 or trim(item->>'email') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'Enter a valid email for every guest.'; end if;
 end loop;
 perform 1 from public.dinner_events where event_year=2027 for update;
 if nullif(trim(p_number),'') is null then
  if (select coalesce(sum(case ticket_type when 'table' then 8 when 'couple' then 2 else 1 end),0) from public.dinner_print_numbers where event_year=2027 and ticket_id is null and voided_at is null and (ticket_type='lecturer')=(p_type='lecturer'))
  + (select coalesce(sum(seat_count),0) from public.dinner_tickets where event_year=2027 and revoked_at is null and (ticket_type='lecturer')=(p_type='lecturer'))
  + (case p_type when 'table' then 8 when 'couple' then 2 else 1 end) >
  (select case when p_type='lecturer' then vip_capacity else guest_capacity end from public.dinner_events where event_year=2027) then raise exception 'Remaining capacity is allocated to printed stock. Use an unused printed number.'; end if;
  serial:=mucosa_security.new_print_number(p_type);
  insert into public.dinner_print_numbers(number,event_year,ticket_type) values(serial,2027,p_type);
 else
  select number into serial from public.dinner_print_numbers where number=upper(trim(p_number)) and event_year=2027 and ticket_type=p_type and ticket_id is null and voided_at is null for update;
  if not found then raise exception 'Printed number is invalid, already assigned or for another ticket type.'; end if;
 end if;
 ticket:=public.dinner_issue(p_receipt,p_type,p_guests);
 update public.dinner_print_numbers set ticket_id=ticket where number=serial;
 update public.dinner_tickets set print_number=serial where id=ticket;
 for item in select value from jsonb_array_elements(p_guests) loop
  idx:=idx+1;
  update public.dinner_admissions set guest_email=lower(trim(item->>'email')) where ticket_id=ticket and guest_index=idx;
 end loop;
 return ticket;
end $$;
-- An email is leased to an authenticated super admin request; guest email is fixed on issue.
create function public.dinner_email_claim(p_ticket uuid,p_guest uuid,p_attempt uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype; a public.dinner_admissions%rowtype;
begin
 perform public.dinner_require_admin(true);
 select * into t from public.dinner_tickets where id=p_ticket and revoked_at is null for update;
 if not found then return null; end if;
 if p_guest is null then
  if t.booking_email is null or t.booking_email_sent_at is not null or (t.booking_email_attempt_at>now()-interval '5 minutes' and not t.booking_email_failed) then return null; end if;
  update public.dinner_tickets set booking_email_attempt=p_attempt,booking_email_attempt_at=now(),booking_email_failed=false where id=t.id;
  return jsonb_build_object('email',t.booking_email,'booking_reference',t.booking_reference,'print_number',t.print_number,'ticket_type',t.ticket_type);
 end if;
 select * into a from public.dinner_admissions where id=p_guest and ticket_id=t.id for update;
 if not found or a.guest_email is null or a.email_sent_at is not null or (a.email_attempt_at>now()-interval '5 minutes' and not a.email_failed) then return null; end if;
 update public.dinner_admissions set email_attempt=p_attempt,email_attempt_at=now(),email_failed=false where id=a.id;
 return jsonb_build_object('email',a.guest_email,'guest_name',a.guest_name,'scan_token',a.scan_token,'guest_index',a.guest_index,'print_number',t.print_number,'ticket_type',t.ticket_type);
end $$;
create function public.dinner_email_result(p_ticket uuid,p_guest uuid,p_attempt uuid,p_sent boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.dinner_require_admin(true);
 if p_guest is null then
  update public.dinner_tickets set booking_email_failed=not p_sent,booking_email_sent_at=case when p_sent then now() else booking_email_sent_at end where id=p_ticket and booking_email_attempt=p_attempt and booking_email_sent_at is null;
 else
  update public.dinner_admissions set email_failed=not p_sent,email_sent_at=case when p_sent then now() else email_sent_at end where id=p_guest and ticket_id=p_ticket and email_attempt=p_attempt and email_sent_at is null;
 end if;
end $$;
revoke execute on function public.dinner_issue(text,text,jsonb) from authenticated;
revoke all on function public.dinner_print_batch(text,integer),public.dinner_print_inventory(),public.dinner_void_stock(uuid),public.dinner_issue_numbered(text,text,jsonb,text),public.dinner_email_claim(uuid,uuid,uuid),public.dinner_email_result(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.dinner_print_batch(text,integer),public.dinner_print_inventory(),public.dinner_void_stock(uuid),public.dinner_issue_numbered(text,text,jsonb,text),public.dinner_email_claim(uuid,uuid,uuid),public.dinner_email_result(uuid,uuid,uuid,boolean) to authenticated;
commit;
