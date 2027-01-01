-- Additive migration. Raw booking-link and session credentials never enter the database.
begin;
create table mucosa_security.dinner_magic_links(
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 ticket_id uuid not null references public.dinner_tickets(id),
 purpose text not null check(purpose in ('invitation','confirmation')),
 expires_at timestamptz not null,
 used_at timestamptz,
 unique(ticket_id,purpose)
);
create table mucosa_security.dinner_confirmation_mail(
 ticket_id uuid primary key references public.dinner_tickets(id),
 created_at timestamptz not null default now(),
 attempt uuid, attempted_at timestamptz, sent_at timestamptz, failed boolean not null default false
);
alter table mucosa_security.dinner_magic_links enable row level security;
alter table mucosa_security.dinner_confirmation_mail enable row level security;
revoke all on mucosa_security.dinner_magic_links,mucosa_security.dinner_confirmation_mail from public,anon,authenticated;
-- Stable per-ticket/purpose HMAC allows safe identical provider retries. Cannot reset a used link.
create function public.dinner_magic_issue(p_ticket uuid,p_hash text,p_purpose text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.dinner_tickets where id=p_ticket and revoked_at is null and booking_email is not null for update;
 if not found then return false; end if;
 if p_purpose='confirmation' and not exists(select 1 from public.dinner_admissions where ticket_id=p_ticket and table_number is not null) then return false; end if;
 insert into mucosa_security.dinner_magic_links(token_hash,ticket_id,purpose,expires_at)
 values(p_hash,p_ticket,p_purpose,least(now()+interval '30 days', timestamptz '2027-04-11 00:00:00+03'))
 on conflict(ticket_id,purpose) do nothing;
 return exists(select 1 from mucosa_security.dinner_magic_links where ticket_id=p_ticket and purpose=p_purpose and token_hash=p_hash);
end $$;
create function public.dinner_magic_redeem(p_hash text,p_session text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l mucosa_security.dinner_magic_links%rowtype; t public.dinner_tickets%rowtype;
begin
 select * into l from mucosa_security.dinner_magic_links where token_hash=p_hash;
 if not found then return null; end if;
 select * into t from public.dinner_tickets where id=l.ticket_id and revoked_at is null for update;
 if not found then return null; end if;
 select * into l from mucosa_security.dinner_magic_links where token_hash=p_hash for update;
 if not found or l.used_at is not null or l.expires_at<=now() then return null; end if;
 update mucosa_security.dinner_magic_links set used_at=now() where token_hash=p_hash;
 delete from mucosa_security.dinner_sessions where ticket_id=t.id;
 insert into mucosa_security.dinner_sessions(token_hash,ticket_id,expires_at) values(p_session,t.id,now()+interval '30 minutes');
 return jsonb_build_object('type',t.ticket_type,'seats',t.seat_count,'price',t.amount_ugx,'assignments',
 (select coalesce(jsonb_agg(jsonb_build_object('table',table_number,'seat',seat_number) order by guest_index),'[]'::jsonb) from public.dinner_admissions where ticket_id=t.id and table_number is not null));
end $$;
-- Reservation and durable mail job share the same transaction and existing event/ticket locks.
create function public.dinner_confirm_and_queue(p_session text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare assignments jsonb; tid uuid;
begin
 assignments:=public.dinner_confirm(p_session);
 tid:=mucosa_security.session_ticket(p_session);
 insert into mucosa_security.dinner_confirmation_mail(ticket_id) values(tid) on conflict do nothing;
 return assignments;
end $$;
-- Only a verified session can claim the existing job. No public access to guest identity or QR.
create function public.dinner_confirmation_claim(p_session text,p_attempt uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.dinner_tickets%rowtype; m mucosa_security.dinner_confirmation_mail%rowtype;
begin
 select * into t from public.dinner_tickets where id=mucosa_security.session_ticket(p_session) and revoked_at is null for update;
 if not found then return null; end if;
 select * into m from mucosa_security.dinner_confirmation_mail where ticket_id=t.id for update;
 if not found then return null; end if;
 if m.sent_at is not null then return jsonb_build_object('sent',true); end if;
 if m.attempted_at>now()-interval '5 minutes' and not m.failed then return null; end if;
 -- Bound failed retry frequency (including malicious reloads).
 if m.attempted_at>now()-interval '30 seconds' then return null; end if;
 update mucosa_security.dinner_confirmation_mail set attempt=p_attempt,attempted_at=now(),failed=false where ticket_id=t.id;
 return jsonb_build_object('id',t.id,'email',t.booking_email,'ticket_type',t.ticket_type,'print_number',coalesce(t.print_number,t.receipt_number),'booking_pile_id',t.booking_pile_id,'booking_short_id',t.booking_short_id,
 'guests',(select jsonb_agg(jsonb_build_object('guest_name',a.guest_name,'guest_index',a.guest_index,'scan_token',a.scan_token,'table_number',a.table_number,'seat_number',a.seat_number) order by a.guest_index) from public.dinner_admissions a where a.ticket_id=t.id));
end $$;
create function public.dinner_confirmation_result(p_ticket uuid,p_attempt uuid,p_sent boolean)
returns void language sql security definer set search_path='' as $$
 update mucosa_security.dinner_confirmation_mail set failed=not p_sent,sent_at=case when p_sent then now() else sent_at end where ticket_id=p_ticket and attempt=p_attempt and sent_at is null;
$$;
-- The payer received PDFs for guests with the same address; suppress duplicate guest email.
create function public.dinner_invitation_mark_guests(p_ticket uuid)
returns void language sql security definer set search_path='' as $$
 update public.dinner_admissions a set email_sent_at=coalesce(a.email_sent_at,now()),email_failed=false
 from public.dinner_tickets t where t.id=p_ticket and t.booking_email_sent_at is not null and a.ticket_id=t.id and lower(trim(a.guest_email))=lower(trim(t.booking_email));
$$;
revoke all on function public.dinner_magic_issue(uuid,text,text),public.dinner_magic_redeem(text,text),public.dinner_confirm_and_queue(text),public.dinner_confirmation_claim(text,uuid),public.dinner_confirmation_result(uuid,uuid,boolean),public.dinner_invitation_mark_guests(uuid) from public,anon,authenticated;
grant execute on function public.dinner_magic_issue(uuid,text,text),public.dinner_magic_redeem(text,text),public.dinner_confirm_and_queue(text),public.dinner_confirmation_claim(text,uuid),public.dinner_confirmation_result(uuid,uuid,boolean),public.dinner_invitation_mark_guests(uuid) to service_role;
commit;
