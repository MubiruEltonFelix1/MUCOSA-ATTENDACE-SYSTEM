begin;
-- Printed stock owns the permanent pile position. Existing identifiers stay unchanged.
create table mucosa_security.dinner_pile_counters(
 event_year integer not null references public.dinner_events(event_year),
 ticket_type text not null check(ticket_type in ('single','couple','lecturer','table')),
 last_number integer not null check(last_number>0),
 primary key(event_year,ticket_type)
);
alter table mucosa_security.dinner_pile_counters enable row level security;
revoke all on mucosa_security.dinner_pile_counters from public,anon,authenticated;
alter table public.dinner_print_numbers add column pile_sequence integer,add column pile_code text;
create unique index dinner_pile_sequence_unique on public.dinner_print_numbers(event_year,ticket_type,pile_sequence);
alter table public.dinner_print_numbers add constraint dinner_pile_code_unique unique(pile_code),
 add constraint dinner_pile_code_format check(pile_code ~ '^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}[SCTV]-[1-9][0-9]*$'),
 add constraint dinner_pile_sequence_positive check(pile_sequence>0);
create function mucosa_security.assign_dinner_pile() returns trigger language plpgsql set search_path='' as $$
declare
 alphabet constant text:='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
 bits bigint;
 random_part text:='';
 letter text;
 i integer;
begin
 if tg_op='UPDATE' and old.pile_code is not null then
  if new.pile_code is distinct from old.pile_code or new.pile_sequence is distinct from old.pile_sequence then raise exception 'Pile positions cannot be changed.'; end if;
  return new;
 end if;
 if new.pile_code is not null or new.pile_sequence is not null then raise exception 'Pile positions are allocated by the database.'; end if;
 insert into mucosa_security.dinner_pile_counters(event_year,ticket_type,last_number) values(new.event_year,new.ticket_type,1)
 on conflict(event_year,ticket_type) do update set last_number=mucosa_security.dinner_pile_counters.last_number+1 returning last_number into new.pile_sequence;
 letter:=case new.ticket_type when 'single' then 'S' when 'couple' then 'C' when 'lecturer' then 'V' else 'T' end;
 -- 30 random bits from a UUID; the type/sequence pair guarantees uniqueness within the event.
 bits:=('x'||substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint;
 for i in 1..6 loop
  random_part:=substr(alphabet,((bits & 31)::integer)+1,1)||random_part;
  bits:=bits>>5;
 end loop;
 new.pile_code:=substr(random_part,1,3)||'-'||substr(random_part,4,3)||letter||'-'||new.pile_sequence::text;
 return new;
end $$;
revoke all on function mucosa_security.assign_dinner_pile() from public,anon,authenticated;
create trigger dinner_assign_pile before insert or update of pile_code,pile_sequence on public.dinner_print_numbers for each row execute function mucosa_security.assign_dinner_pile();
-- Assign historic stock in creation order. Never recycle positions of voided/issued stock.
do $$ declare n record;
begin
 for n in select number from public.dinner_print_numbers where pile_code is null order by created_at,number loop
  update public.dinner_print_numbers set pile_code=null where number=n.number;
 end loop;
end $$;
alter table public.dinner_print_numbers alter column pile_sequence set not null,alter column pile_code set not null;
alter table public.dinner_tickets add column booking_pile_id text unique references public.dinner_print_numbers(pile_code);
create function mucosa_security.sync_dinner_pile() returns trigger language plpgsql set search_path='' as $$
begin
 select pile_code into new.booking_pile_id from public.dinner_print_numbers where number=new.print_number;
 return new;
end $$;
revoke all on function mucosa_security.sync_dinner_pile() from public,anon,authenticated;
create trigger dinner_sync_pile before insert or update of print_number on public.dinner_tickets for each row execute function mucosa_security.sync_dinner_pile();
update public.dinner_tickets t set booking_pile_id=n.pile_code from public.dinner_print_numbers n where n.number=t.print_number;
-- Inventory shows physical pile order, including codes on all stock.
create or replace function public.dinner_print_inventory() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.dinner_require_admin(true);
 return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'type',b.ticket_type,'quantity',b.quantity,'created_at',b.created_at,'numbers',(select jsonb_agg(jsonb_build_object('number',n.number,'pile_code',n.pile_code,'pile_sequence',n.pile_sequence,'status',case when n.voided_at is not null then 'void' when t.revoked_at is not null then 'revoked' when n.ticket_id is not null then 'issued' else 'unused' end) order by n.pile_sequence) from public.dinner_print_numbers n left join public.dinner_tickets t on t.id=n.ticket_id where n.batch_id=b.id)) order by b.created_at desc) from public.dinner_print_batches b where b.event_year=2027),'[]'::jsonb);
end $$;
-- Allocate stock in sequence order, rather than its random original serial order.
do $$ declare p record; definition text; changed text;
begin
 for p in select oid from pg_proc where pronamespace='public'::regnamespace and proname in ('dinner_sell','dinner_link_receipt') loop
  definition:=pg_get_functiondef(p.oid);
  changed:=replace(definition,'order by created_at,number limit 1 for update','order by pile_sequence limit 1 for update');
  if changed=definition then raise exception 'Expected stock allocator not found: %',p.oid::regprocedure; end if;
  execute changed;
 end loop;
end $$;
-- New pile aliases use the identical OTP logic and per-ticket cooldown.
create function public.dinner_otp_request_pile(p_pile text,p_challenge uuid,p_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare normalized text; ref uuid;
begin
 if p_pile is null or length(p_pile)>40 then return null; end if;
 normalized:=upper(regexp_replace(p_pile,'[[:space:]-]+','','g'));
 if normalized !~ '^[2-9A-HJ-NP-Z]{6}[SCTV][1-9][0-9]{0,8}$' then return null; end if;
 select booking_reference into ref from public.dinner_tickets where booking_pile_id=substr(normalized,1,3)||'-'||substr(normalized,4,4)||'-'||substr(normalized,8) and event_year=2027 and revoked_at is null;
 if not found then return null; end if;
 return public.dinner_otp_request(ref,p_challenge,p_hash);
end $$;
revoke all on function public.dinner_otp_request_pile(text,uuid,text) from public,anon,authenticated;
grant execute on function public.dinner_otp_request_pile(text,uuid,text) to service_role;
commit;
