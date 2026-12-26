-- Dinner ticketing is isolated from membership cards and receipts.
-- Run once in the target Supabase project, first in staging.
begin;
create table if not exists public.dinner_events (
  event_year integer primary key,
  event_date date not null,
  guest_capacity integer not null check (guest_capacity > 0),
  vip_capacity integer not null check (vip_capacity > 0),
  table_price_ugx numeric(12,2) check (table_price_ugx > 0)
);
insert into public.dinner_events(event_year,event_date,guest_capacity,vip_capacity)
values (2027,'2027-04-10',64,16) on conflict do nothing;
create table if not exists public.dinner_tickets (
  id uuid primary key default gen_random_uuid(),
  event_year integer not null references public.dinner_events(event_year),
  receipt_id uuid not null unique references public.receipts(id) on delete restrict,
  receipt_number text not null unique,
  ticket_type text not null check (ticket_type in ('single','couple','lecturer','table')),
  seat_count integer not null check (
    (ticket_type in ('single','lecturer') and seat_count=1) or
    (ticket_type='couple' and seat_count=2) or (ticket_type='table' and seat_count=8)),
  booking_reference uuid not null unique default gen_random_uuid(),
  amount_ugx numeric(12,2) not null check(amount_ugx>0),
  issued_by uuid not null references public.admins(id),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(id,event_year)
);
create table if not exists public.dinner_admissions (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null,
  event_year integer not null,
  guest_index integer not null check(guest_index between 1 and 8),
  guest_name text not null check(length(guest_name) between 2 and 100),
  guest_ref text not null check(length(guest_ref) between 2 and 60),
  scan_token uuid not null unique default gen_random_uuid(),
  table_number integer check(table_number between 1 and 10),
  seat_number integer check(seat_number between 1 and 8),
  checked_in_at timestamptz,
  checked_in_by uuid references public.admins(id),
  foreign key(ticket_id,event_year) references public.dinner_tickets(id,event_year),
  unique(ticket_id,guest_index),
  unique(event_year,guest_ref),
  check((table_number is null) = (seat_number is null))
);
create unique index if not exists dinner_unique_seat on public.dinner_admissions(event_year,table_number,seat_number) where table_number is not null;
alter table public.dinner_events enable row level security;
alter table public.dinner_tickets enable row level security;
alter table public.dinner_admissions enable row level security;
-- No direct client writes or token reads; all operations go via role-checked RPCs.
revoke all on public.dinner_events,public.dinner_tickets,public.dinner_admissions from anon,authenticated;

create or replace function public.dinner_require_admin(p_super boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid := auth.uid();
begin
 if v_id is null or not exists(select 1 from public.admins a where a.id=v_id and a.is_active and (not p_super or a.role='super_admin')) then
   raise exception 'Not authorized for Dinner Tickets.';
 end if;
 return v_id;
end $$;
revoke all on function public.dinner_require_admin(boolean) from public,anon,authenticated;

-- A receipt must already have been issued by the manual-payments system for the dinner.
-- Serializing on the event row makes competing issues respect capacity.
create or replace function public.dinner_issue(p_receipt text,p_type text,p_guests jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid := public.dinner_require_admin(true);
 v_event public.dinner_events%rowtype;
 v_receipt public.receipts%rowtype;
 v_ticket uuid;
 v_count integer;
 v_price numeric;
 v_used integer;
 v_guest jsonb;
 v_index integer := 0;
 v_ref text;
 v_name text;
begin
 if p_type not in ('single','couple','lecturer','table') or p_type is null then raise exception 'Invalid ticket type.'; end if;
 v_count := case p_type when 'couple' then 2 when 'table' then 8 else 1 end;
 if p_guests is null or jsonb_typeof(p_guests)<>'array' or jsonb_array_length(p_guests)<>v_count then raise exception 'Provide one identity reference for every guest.'; end if;
 select * into strict v_event from public.dinner_events where event_year=2027 for update;
 v_price := case p_type when 'single' then 65000 when 'couple' then 120000 when 'lecturer' then 100000 else v_event.table_price_ugx end;
 if v_price is null then raise exception 'Full-table price is not configured.'; end if;
 if not exists(select 1 from public.settings where id=1 and upper(currency)='UGX') then raise exception 'Receipt currency must be UGX.'; end if;
 select * into v_receipt from public.receipts where lower(receipt_number)=lower(trim(p_receipt)) for update;
 if not found or v_receipt.description !~* 'dinner' or v_receipt.description !~ '2027' or v_receipt.amount<>v_price then raise exception 'A matching dinner receipt with the correct amount is required.'; end if;
 if exists(select 1 from public.dinner_tickets where receipt_id=v_receipt.id) then raise exception 'This receipt has already issued a dinner ticket.'; end if;
 select coalesce(sum(t.seat_count),0)::integer into v_used from public.dinner_tickets t
 where t.event_year=2027 and t.revoked_at is null and (t.ticket_type='lecturer')=(p_type='lecturer');
 if v_used+v_count > (case when p_type='lecturer' then v_event.vip_capacity else v_event.guest_capacity end) then raise exception 'Not enough remaining admission capacity.'; end if;
 insert into public.dinner_tickets(event_year,receipt_id,receipt_number,ticket_type,seat_count,amount_ugx,issued_by)
 values(2027,v_receipt.id,v_receipt.receipt_number,p_type,v_count,v_price,v_actor) returning id into v_ticket;
 for v_guest in select value from jsonb_array_elements(p_guests) loop
   v_index:=v_index+1;
   v_name:=trim(v_guest->>'name'); v_ref:=upper(regexp_replace(trim(v_guest->>'ref'),'[[:space:]]+','','g'));
   if v_name is null or v_ref is null or length(v_name) not between 2 and 100 or length(v_ref) not between 2 and 60 then raise exception 'Invalid guest name or reference.'; end if;
   insert into public.dinner_admissions(ticket_id,event_year,guest_index,guest_name,guest_ref)
   values(v_ticket,2027,v_index,v_name,v_ref);
 end loop;
 insert into public.audit_logs(admin_id, action,target_type,target_id,details)
 values(v_actor,'dinner.issue','dinner_ticket',v_ticket::text,v_receipt.receipt_number);
 return v_ticket;
exception when unique_violation then raise exception 'A receipt or guest reference has already been used for this event.';
end $$;
revoke all on function public.dinner_issue(text,text,jsonb) from public,anon;
grant execute on function public.dinner_issue(text,text,jsonb) to authenticated;

create or replace function public.dinner_list()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.dinner_require_admin(true);
 return coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('guests',
   (select jsonb_agg(to_jsonb(a) order by a.guest_index) from public.dinner_admissions a where a.ticket_id=t.id)) order by t.issued_at desc)
   from public.dinner_tickets t where t.event_year=2027),'[]'::jsonb);
end $$;
revoke all on function public.dinner_list() from public,anon;
grant execute on function public.dinner_list() to authenticated;

-- Inspecting a pass is separate from admission; a repeat scan cannot admit twice.
create or replace function public.dinner_scan(p_token uuid,p_admit boolean default false,p_identity_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid := public.dinner_require_admin(false);
 v_adm public.dinner_admissions%rowtype;
 v_ticket public.dinner_tickets%rowtype;
 v_date date;
 v_status text;
begin
 select * into v_adm from public.dinner_admissions where scan_token=p_token;
 if not found then return jsonb_build_object('status','invalid'); end if;
 select * into strict v_ticket from public.dinner_tickets where id=v_adm.ticket_id for update;
 select * into strict v_adm from public.dinner_admissions where id=v_adm.id for update;
 select event_date into v_date from public.dinner_events where event_year=v_adm.event_year;
 if v_ticket.revoked_at is not null then v_status:='revoked';
 elsif v_adm.checked_in_at is not null then v_status:='already_used';
 elsif v_adm.table_number is null then v_status:='unassigned';
 elsif (now() at time zone 'Africa/Kampala')::date<>v_date then v_status:='not_event_day';
 elsif p_admit then
   if p_identity_confirmed is not true then raise exception 'Confirm guest identity first.'; end if;
   update public.dinner_admissions set checked_in_at=now(),checked_in_by=v_actor where id=v_adm.id returning * into v_adm;
   insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(v_actor,'dinner.admit','dinner_admission',v_adm.id::text,v_ticket.receipt_number);
   v_status:='admitted';
 else v_status:='valid';
 end if;
 return jsonb_build_object('status',v_status,'guest_name',v_adm.guest_name,'guest_ref',v_adm.guest_ref,'ticket_type',v_ticket.ticket_type,'table_number',v_adm.table_number,'seat_number',v_adm.seat_number,'checked_in_at',v_adm.checked_in_at);
end $$;
revoke all on function public.dinner_scan(uuid,boolean,boolean) from public,anon;
grant execute on function public.dinner_scan(uuid,boolean,boolean) to authenticated;

create or replace function public.dinner_revoke(p_ticket uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid := public.dinner_require_admin(true); v_ticket public.dinner_tickets%rowtype;
begin
 select * into v_ticket from public.dinner_tickets where id=p_ticket and event_year=2027 for update;
 if not found or v_ticket.revoked_at is not null then raise exception 'Ticket is not active.'; end if;
 if exists(select 1 from public.dinner_admissions where ticket_id=p_ticket and checked_in_at is not null) then raise exception 'Cannot revoke an admitted group.'; end if;
 update public.dinner_tickets set revoked_at=now() where id=p_ticket;
 update public.dinner_admissions set table_number=null,seat_number=null where ticket_id=p_ticket;
 insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(v_actor,'dinner.revoke','dinner_ticket',p_ticket::text,v_ticket.receipt_number);
end $$;
revoke all on function public.dinner_revoke(uuid) from public,anon;
grant execute on function public.dinner_revoke(uuid) to authenticated;
commit;
