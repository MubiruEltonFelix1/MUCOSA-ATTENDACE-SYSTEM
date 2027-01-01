-- Archived test sales remain auditable; no valid credential or receipt number is recycled.
begin;
alter table public.receipts add column dinner_test_voided_at timestamptz;
-- Ordinary staff receipt listing, totals, downloads and edits must not include voided test receipts.
alter policy receipts_read on public.receipts using (mucosa_security.is_staff(false) and dinner_test_voided_at is null);
alter policy receipts_update on public.receipts using (mucosa_security.is_staff(false) and dinner_test_voided_at is null) with check (mucosa_security.is_staff(false) and dinner_test_voided_at is null);
alter policy receipts_insert on public.receipts with check (mucosa_security.is_staff(false) and dinner_test_voided_at is null);
alter policy receipts_delete on public.receipts using (mucosa_security.is_staff(true) and dinner_test_voided_at is null);
create table mucosa_security.dinner_test_archive(
 ticket_id uuid primary key references public.dinner_tickets(id),
 actor uuid not null references public.admins(id), archived_at timestamptz not null default now(),
 receipt_snapshot jsonb not null, guest_snapshot jsonb not null, ticket_snapshot jsonb not null
);
alter table mucosa_security.dinner_test_archive enable row level security;
revoke all on mucosa_security.dinner_test_archive from public,anon,authenticated;
-- Service-role only. Server action first verifies administrator identity and password.
create function public.dinner_reset_selected_tests(p_actor uuid,p_ids uuid[],p_confirmation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype; n integer:=0; released integer:=0;
begin
 if not exists(select 1 from public.admins where id=p_actor and is_active and role='super_admin') then raise exception 'Not authorized'; end if;
 if p_confirmation is distinct from 'RESET TEST TICKETS' or p_ids is null or cardinality(p_ids) not between 1 and 20 or (select count(distinct x) from unnest(p_ids) x)<>cardinality(p_ids) then raise exception 'Select specific test tickets and confirm'; end if;
 perform 1 from public.dinner_events where event_year=2027 for update;
 -- Lock selected tickets and fail atomically if any is missing, revoked or admitted.
 perform 1 from public.dinner_tickets where id=any(p_ids) order by id for update;
 if (select count(*) from public.dinner_tickets where id=any(p_ids) and event_year=2027 and revoked_at is null)<>cardinality(p_ids) then raise exception 'Selection changed; refresh before resetting'; end if;
 if exists(select 1 from public.dinner_admissions where ticket_id=any(p_ids) and checked_in_at is not null) then raise exception 'Cannot reset an admitted ticket'; end if;
 for t in select * from public.dinner_tickets where id=any(p_ids) loop
  insert into mucosa_security.dinner_test_archive(ticket_id,actor,receipt_snapshot,guest_snapshot,ticket_snapshot)
  select t.id,p_actor,to_jsonb(r),
    (select coalesce(jsonb_agg(to_jsonb(a)-'scan_token' order by guest_index),'[]'::jsonb) from public.dinner_admissions a where a.ticket_id=t.id),
    to_jsonb(t)-'booking_reference'-'sale_fingerprint'
  from public.receipts r where r.id=t.receipt_id;
  released:=released+(select count(*) from public.dinner_admissions where ticket_id=t.id and table_number is not null);
  update public.dinner_tickets set revoked_at=now(),transaction_reference=null where id=t.id;
  -- Original guest identifiers retained in private archive; no conflict for a subsequent legitimate sale.
  update public.dinner_admissions set table_number=null,seat_number=null,guest_ref='VOID-TEST-'||id::text where ticket_id=t.id;
  delete from mucosa_security.dinner_holds where ticket_id=t.id;
  delete from mucosa_security.dinner_sessions where ticket_id=t.id;
  update mucosa_security.dinner_challenges set consumed=true where ticket_id=t.id;
  update mucosa_security.dinner_magic_links set used_at=coalesce(used_at,now()) where ticket_id=t.id;
  update public.receipts set dinner_test_voided_at=now(),notes=concat_ws(E'\n',nullif(notes,''),'VOID — TEST TRANSACTION; original retained for audit.') where id=t.receipt_id;
  insert into public.audit_logs(admin_id,action,target_type,target_id,details) values(p_actor,'dinner.test_reset','dinner_ticket',t.id,'Voided test receipt '||t.receipt_number||'; original archived; printed number retired.');
  n:=n+1;
 end loop;
 return jsonb_build_object('tickets',n,'seats_released',released);
end $$;
revoke all on function public.dinner_reset_selected_tests(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.dinner_reset_selected_tests(uuid,uuid[],text) to service_role;
-- Sandbox is physically separate from production ticket, receipt, print, admission and booking tables.
create table mucosa_security.dinner_sandbox_tickets(
 id uuid primary key default gen_random_uuid(), actor uuid not null references public.admins(id),
 ticket_type text not null check(ticket_type in ('single','couple','lecturer','table')),
 guest_count integer not null check(guest_count in (1,2,8)), email text not null,
 created_at timestamptz not null default now(), reset_at timestamptz
);
create table mucosa_security.dinner_sandbox_guests(
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references mucosa_security.dinner_sandbox_tickets(id),
 actor uuid not null references public.admins(id), guest_index integer not null, scan_token uuid not null unique default gen_random_uuid(),
 table_number integer check(table_number between 1 and 10), seat_number integer check(seat_number between 1 and 8),
 checked_in_at timestamptz, unique(ticket_id,guest_index),
 check((table_number is null)=(seat_number is null))
);
create unique index dinner_sandbox_unique_seat on mucosa_security.dinner_sandbox_guests(actor,table_number,seat_number) where table_number is not null;
alter table mucosa_security.dinner_sandbox_tickets enable row level security;
alter table mucosa_security.dinner_sandbox_guests enable row level security;
revoke all on mucosa_security.dinner_sandbox_tickets,mucosa_security.dinner_sandbox_guests from public,anon,authenticated;
create function mucosa_security.dinner_sandbox_actor(p_actor uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.admins where id=p_actor and is_active and role='super_admin') then raise exception 'Not authorized'; end if;
 -- Serialize this administrator's sandbox operations only; never lock real event.
 perform pg_advisory_xact_lock(hashtextextended('dinner-sandbox:'||p_actor::text,0));
end $$;
create function public.dinner_sandbox_list(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform mucosa_security.dinner_sandbox_actor(p_actor);
 return coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('guests',(select jsonb_agg(to_jsonb(g) order by guest_index) from mucosa_security.dinner_sandbox_guests g where g.ticket_id=t.id)) order by t.created_at desc) from mucosa_security.dinner_sandbox_tickets t where t.actor=p_actor and t.reset_at is null),'[]'::jsonb);
end $$;
create function public.dinner_sandbox_issue(p_actor uuid,p_type text,p_email text)
returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid; n integer;
begin
 perform mucosa_security.dinner_sandbox_actor(p_actor);
 if p_type not in ('single','couple','lecturer','table') or p_email is null or length(p_email)>254 then raise exception 'Invalid test ticket'; end if;
 if (select count(*) from mucosa_security.dinner_sandbox_tickets where actor=p_actor and reset_at is null)>=20 then raise exception 'Reset the sandbox before creating more test tickets'; end if;
 n:=case p_type when 'couple' then 2 when 'table' then 8 else 1 end;
 insert into mucosa_security.dinner_sandbox_tickets(actor,ticket_type,guest_count,email) values(p_actor,p_type,n,p_email) returning id into tid;
 insert into mucosa_security.dinner_sandbox_guests(ticket_id,actor,guest_index) select tid,p_actor,i from generate_series(1,n) i;
 return tid;
end $$;
create function public.dinner_sandbox_reserve(p_actor uuid,p_ticket uuid,p_table integer,p_seats integer[])
returns void language plpgsql security definer set search_path='' as $$
declare t mucosa_security.dinner_sandbox_tickets%rowtype;
begin
 perform mucosa_security.dinner_sandbox_actor(p_actor);
 select * into t from mucosa_security.dinner_sandbox_tickets where id=p_ticket and actor=p_actor and reset_at is null for update;
 if not found then raise exception 'Test ticket not found'; end if;
 if p_table is null or p_table not between 1 and 10 or (p_table<=2)<>(t.ticket_type='lecturer') or p_seats is null or cardinality(p_seats)<>t.guest_count or (select count(distinct s) from unnest(p_seats) s)<>t.guest_count or exists(select 1 from unnest(p_seats) s where s not between 1 and 8) then raise exception 'Choose the correct number of distinct seats in the correct zone'; end if;
 if exists(select 1 from mucosa_security.dinner_sandbox_guests where ticket_id=t.id and table_number is not null) then raise exception 'Already reserved'; end if;
 update mucosa_security.dinner_sandbox_guests set table_number=p_table,seat_number=p_seats[guest_index] where ticket_id=t.id;
exception when unique_violation then raise exception 'Test seat already reserved';
end $$;
create function public.dinner_sandbox_scan(p_actor uuid,p_token uuid,p_admit boolean)
returns text language plpgsql security definer set search_path='' as $$
declare g mucosa_security.dinner_sandbox_guests%rowtype;
begin
 perform mucosa_security.dinner_sandbox_actor(p_actor);
 select a.* into g from mucosa_security.dinner_sandbox_guests a join mucosa_security.dinner_sandbox_tickets t on t.id=a.ticket_id where a.scan_token=p_token and a.actor=p_actor and t.reset_at is null for update of a;
 if not found then return 'invalid test pass'; end if;
 if g.checked_in_at is not null then return 'already admitted (test)'; end if;
 if g.table_number is null then return 'seat not reserved (test)'; end if;
 if p_admit then update mucosa_security.dinner_sandbox_guests set checked_in_at=now() where id=g.id;return 'admitted (test only)';end if;
 return 'valid test pass';
end $$;
create function public.dinner_sandbox_reset(p_actor uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform mucosa_security.dinner_sandbox_actor(p_actor);
 update mucosa_security.dinner_sandbox_guests set table_number=null,seat_number=null where actor=p_actor;
 update mucosa_security.dinner_sandbox_tickets set reset_at=now() where actor=p_actor and reset_at is null;
end $$;
revoke all on function mucosa_security.dinner_sandbox_actor(uuid),public.dinner_sandbox_list(uuid),public.dinner_sandbox_issue(uuid,text,text),public.dinner_sandbox_reserve(uuid,uuid,integer,integer[]),public.dinner_sandbox_scan(uuid,uuid,boolean),public.dinner_sandbox_reset(uuid) from public,anon,authenticated;
grant execute on function public.dinner_sandbox_list(uuid),public.dinner_sandbox_issue(uuid,text,text),public.dinner_sandbox_reserve(uuid,uuid,integer,integer[]),public.dinner_sandbox_scan(uuid,uuid,boolean),public.dinner_sandbox_reset(uuid) to service_role;
commit;
