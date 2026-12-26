-- Guest verification and booking RPCs are callable only by the trusted server.
begin;
alter table public.dinner_tickets add column booking_email text;
update public.dinner_tickets t set booking_email=lower(trim(r.payer_email)) from public.receipts r where r.id=t.receipt_id;
create function mucosa_security.capture_booking_email() returns trigger language plpgsql set search_path='' as $$
begin
 select lower(trim(payer_email)) into new.booking_email from public.receipts where id=new.receipt_id;
 if new.booking_email is null or new.booking_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'A valid payer email is required for seat booking.'; end if;
 return new;
end $$;
create trigger dinner_capture_email before insert on public.dinner_tickets for each row execute function mucosa_security.capture_booking_email();
create table mucosa_security.dinner_challenges(
 id uuid primary key, ticket_id uuid not null references public.dinner_tickets(id), code_hash text not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 attempts integer not null default 0, consumed boolean not null default false
);
create index dinner_challenges_ticket_time on mucosa_security.dinner_challenges(ticket_id,created_at);
create table mucosa_security.dinner_sessions(
 token_hash text primary key, ticket_id uuid not null references public.dinner_tickets(id), expires_at timestamptz not null
);
create table mucosa_security.dinner_holds(
 event_year integer not null, table_number integer not null check(table_number between 1 and 10),
 seat_number integer not null check(seat_number between 1 and 8),
 ticket_id uuid not null references public.dinner_tickets(id), guest_index integer not null check(guest_index between 1 and 8),
 expires_at timestamptz not null, primary key(event_year,table_number,seat_number), unique(ticket_id,guest_index)
);
revoke all on all tables in schema mucosa_security from public,anon,authenticated;
alter table mucosa_security.dinner_challenges enable row level security;
alter table mucosa_security.dinner_sessions enable row level security;
alter table mucosa_security.dinner_holds enable row level security;
create function public.dinner_otp_request(p_reference uuid,p_challenge uuid,p_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype;
begin
 select * into t from public.dinner_tickets where booking_reference=p_reference and revoked_at is null for update;
 if not found or t.booking_email is null then return null; end if;
 if exists(select 1 from mucosa_security.dinner_challenges where ticket_id=t.id and created_at>now()-interval '60 seconds')
 or (select count(*) from mucosa_security.dinner_challenges where ticket_id=t.id and created_at>now()-interval '1 hour')>=5 then return null; end if;
 update mucosa_security.dinner_challenges set consumed=true where ticket_id=t.id and not consumed;
 insert into mucosa_security.dinner_challenges(id,ticket_id,code_hash,expires_at) values(p_challenge,t.id,p_hash,now()+interval '10 minutes');
 return t.booking_email;
end $$;
create function public.dinner_otp_verify(p_challenge uuid,p_hash text,p_session text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c mucosa_security.dinner_challenges%rowtype; t public.dinner_tickets%rowtype;
begin
 -- Same lock order as OTP request; recheck challenge after obtaining ticket lock.
 select * into c from mucosa_security.dinner_challenges where id=p_challenge;
 if not found then return null; end if;
 select * into t from public.dinner_tickets where id=c.ticket_id and revoked_at is null for update;
 if not found then return null; end if;
 select * into c from mucosa_security.dinner_challenges where id=p_challenge for update;
 if c.consumed or c.expires_at<=now() or c.attempts>=5 then return null; end if;
 update mucosa_security.dinner_challenges set attempts=attempts+1,consumed=(code_hash=p_hash) where id=c.id;
 if c.code_hash<>p_hash then return null; end if;
 delete from mucosa_security.dinner_sessions where ticket_id=t.id;
 insert into mucosa_security.dinner_sessions(token_hash,ticket_id,expires_at) values(p_session,t.id,now()+interval '30 minutes');
 return jsonb_build_object('type',t.ticket_type,'seats',t.seat_count,'price',t.amount_ugx,'assignments',
 (select coalesce(jsonb_agg(jsonb_build_object('table',table_number,'seat',seat_number) order by guest_index),'[]'::jsonb) from public.dinner_admissions where ticket_id=t.id and table_number is not null));
end $$;
create function public.dinner_availability()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('table',table_number,'seat',seat_number)), '[]'::jsonb)
 from (select a.table_number,a.seat_number from public.dinner_admissions a where a.event_year=2027 and a.table_number is not null
 union select h.table_number,h.seat_number from mucosa_security.dinner_holds h join public.dinner_tickets t on t.id=h.ticket_id where h.event_year=2027 and h.expires_at>now() and t.revoked_at is null) s;
$$;
create function mucosa_security.session_ticket(p_session text)
returns uuid language sql stable security definer set search_path='' as $$
 select ticket_id from mucosa_security.dinner_sessions where token_hash=p_session and expires_at>now();
$$;
create function public.dinner_hold(p_session text,p_seats jsonb)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype; s record; expires timestamptz:=now()+interval '5 minutes'; i integer:=0; first_table integer;
begin
 perform 1 from public.dinner_events where event_year=2027 for update;
 select * into t from public.dinner_tickets where id=mucosa_security.session_ticket(p_session) and revoked_at is null for update;
 if not found then raise exception 'Session expired or ticket unavailable.'; end if;
 if exists(select 1 from public.dinner_admissions where ticket_id=t.id and table_number is not null) then raise exception 'Seats already confirmed.'; end if;
 if p_seats is null or jsonb_typeof(p_seats)<>'array' then raise exception 'Invalid seats.'; end if;
 if jsonb_array_length(p_seats)<>t.seat_count then raise exception 'Select the correct number of seats.'; end if;
 delete from mucosa_security.dinner_holds h where h.expires_at<=now() or h.ticket_id=t.id or exists(select 1 from public.dinner_tickets x where x.id=h.ticket_id and x.revoked_at is not null);
 for s in select * from jsonb_to_recordset(p_seats) as x("table" integer,seat integer) loop
  i:=i+1;
  if s."table" is null or s.seat is null or s."table" not between 1 and 10 or s.seat not between 1 and 8 or (s."table"<=2)<>(t.ticket_type='lecturer') then raise exception 'Invalid seating zone.'; end if;
  if i=1 then first_table:=s."table"; end if;
  if t.ticket_type='table' and s."table"<>first_table then raise exception 'Full-table booking must use one table.'; end if;
  if exists(select 1 from public.dinner_admissions where event_year=2027 and table_number=s."table" and seat_number=s.seat) then raise exception 'Seat no longer available.'; end if;
  insert into mucosa_security.dinner_holds(event_year,table_number,seat_number,ticket_id,guest_index,expires_at) values(2027,s."table",s.seat,t.id,i,expires);
 end loop;
 return expires;
exception when unique_violation then raise exception 'Seat no longer available.';
end $$;
create function public.dinner_confirm(p_session text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype;
begin
 perform 1 from public.dinner_events where event_year=2027 for update;
 select * into t from public.dinner_tickets where id=mucosa_security.session_ticket(p_session) and revoked_at is null for update;
 if not found then raise exception 'Session expired or ticket unavailable.'; end if;
 if not exists(select 1 from public.dinner_admissions where ticket_id=t.id and table_number is not null) then
  if (select count(*) from mucosa_security.dinner_holds where ticket_id=t.id and expires_at>now())<>t.seat_count then raise exception 'Seat hold expired. Select your seats again.'; end if;
  update public.dinner_admissions a set table_number=h.table_number,seat_number=h.seat_number from mucosa_security.dinner_holds h where a.ticket_id=t.id and h.ticket_id=t.id and a.guest_index=h.guest_index;
  delete from mucosa_security.dinner_holds where ticket_id=t.id;
 end if;
 return (select jsonb_agg(jsonb_build_object('table',table_number,'seat',seat_number) order by guest_index) from public.dinner_admissions where ticket_id=t.id);
end $$;
revoke all on function mucosa_security.session_ticket(text),mucosa_security.capture_booking_email() from public,anon,authenticated;
revoke all on function public.dinner_otp_request(uuid,uuid,text),public.dinner_otp_verify(uuid,text,text),public.dinner_availability(),public.dinner_hold(text,jsonb),public.dinner_confirm(text) from public,anon,authenticated;
grant execute on function public.dinner_otp_request(uuid,uuid,text),public.dinner_otp_verify(uuid,text,text),public.dinner_availability(),public.dinner_hold(text,jsonb),public.dinner_confirm(text) to service_role;
commit;
