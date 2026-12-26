begin;
-- An additional readable identifier, not a replacement for the UUID, print number or QR token.
alter table public.dinner_tickets add column booking_short_id text;
alter table public.dinner_tickets add constraint dinner_short_id_format check(booking_short_id ~ '^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$');
create unique index dinner_short_id_unique on public.dinner_tickets(booking_short_id);
create function mucosa_security.new_dinner_short_id() returns text language plpgsql volatile set search_path='' as $$
declare
 alphabet constant text:='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
 bits bigint;
 code text;
 candidate text;
 i integer;
begin
 loop
  -- First 40 UUID bits are random; version and variant bits occur later.
  bits:=('x'||substr(replace(gen_random_uuid()::text,'-',''),1,10))::bit(40)::bigint;
  code:='';
  for i in 1..8 loop
   code:=substr(alphabet,((bits & 31)::integer)+1,1)||code;
   bits:=bits>>5;
  end loop;
  candidate:=substr(code,1,4)||'-'||substr(code,5,4);
  if not exists(select 1 from public.dinner_tickets where booking_short_id=candidate) then return candidate; end if;
 end loop;
end $$;
revoke all on function mucosa_security.new_dinner_short_id() from public,anon,authenticated;
update public.dinner_tickets set booking_short_id=mucosa_security.new_dinner_short_id() where booking_short_id is null;
alter table public.dinner_tickets alter column booking_short_id set default mucosa_security.new_dinner_short_id(),alter column booking_short_id set not null;
-- Both aliases call exactly the same OTP logic, so cooldowns, rate limits,
-- consumed challenges, revocation checks and authorization remain shared.
create function public.dinner_otp_request_short(p_short text,p_challenge uuid,p_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare normalized text; ref uuid;
begin
 if p_short is null or length(p_short)>32 then return null; end if;
 normalized:=upper(regexp_replace(p_short,'[[:space:]-]+','','g'));
 if normalized !~ '^[2-9A-HJ-NP-Z]{8}$' then return null; end if;
 select booking_reference into ref from public.dinner_tickets
 where booking_short_id=substr(normalized,1,4)||'-'||substr(normalized,5,4) and event_year=2027 and revoked_at is null;
 if not found then return null; end if;
 return public.dinner_otp_request(ref,p_challenge,p_hash);
end $$;
revoke all on function public.dinner_otp_request_short(text,uuid,text) from public,anon,authenticated;
grant execute on function public.dinner_otp_request_short(text,uuid,text) to service_role;
commit;
