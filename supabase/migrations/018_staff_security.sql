-- Restrict legacy administrative operations to active staff.
begin;
create schema if not exists mucosa_security;
revoke all on schema mucosa_security from public,anon,authenticated;
grant usage on schema mucosa_security to authenticated;
create or replace function mucosa_security.is_staff(p_super boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.admins where id=auth.uid() and is_active and role in ('admin','super_admin') and (not p_super or role='super_admin'));
$$;
revoke all on function mucosa_security.is_staff(boolean) from public,anon;
grant execute on function mucosa_security.is_staff(boolean) to authenticated;
create or replace function mucosa_security.require_staff(p_super boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not mucosa_security.is_staff(p_super) then raise insufficient_privilege using message='Active staff authorization required.'; end if;
end $$;
revoke all on function mucosa_security.require_staff(boolean) from public,anon,authenticated;
alter policy admins_read on public.admins using (id=auth.uid() or mucosa_security.is_staff(false));
alter policy admins_update_own on public.admins using (id=auth.uid() and role='admin' and is_active and mucosa_security.is_staff(false)) with check (id=auth.uid() and role='admin' and is_active);
alter policy audit_logs_insert on public.audit_logs with check (mucosa_security.is_staff(false) and admin_id=auth.uid());
alter policy audit_logs_read_super on public.audit_logs using (mucosa_security.is_staff(true));
alter policy delete_requests_insert on public.delete_requests with check (mucosa_security.is_staff(false) and requested_by=auth.uid());
alter policy delete_requests_read on public.delete_requests using (mucosa_security.is_staff(false));
alter policy delete_requests_delete_super on public.delete_requests using (mucosa_security.is_staff(true));
alter policy delete_requests_update_super on public.delete_requests using (mucosa_security.is_staff(true)) with check (mucosa_security.is_staff(true));
alter policy email_history_insert on public.email_history with check (mucosa_security.is_staff(false));
alter policy email_history_read on public.email_history using (mucosa_security.is_staff(false));
alter policy members_read on public.members using (mucosa_security.is_staff(false));
alter policy members_insert on public.members with check (mucosa_security.is_staff(false));
alter policy members_update on public.members using (mucosa_security.is_staff(false)) with check (mucosa_security.is_staff(false));
alter policy members_delete on public.members using (mucosa_security.is_staff(true));
alter policy receipts_read on public.receipts using (mucosa_security.is_staff(false));
alter policy receipts_insert on public.receipts with check (mucosa_security.is_staff(false));
alter policy receipts_update on public.receipts using (mucosa_security.is_staff(false)) with check (mucosa_security.is_staff(false));
alter policy receipts_delete on public.receipts using (mucosa_security.is_staff(true));
alter policy settings_read on public.settings using (mucosa_security.is_staff(false));
alter policy settings_insert on public.settings with check (mucosa_security.is_staff(false));
alter policy settings_update on public.settings using (mucosa_security.is_staff(false)) with check (mucosa_security.is_staff(false));
-- Apply checks to all existing overloads without replacing their business logic.
do $$
declare p record; body text; guarded text;
begin
 for p in select pr.oid, pr.proname, l.lanname from pg_proc pr join pg_namespace n on n.oid=pr.pronamespace join pg_language l on l.oid=pr.prolang
 where n.nspname='public' and pr.proname in ('register_member','register_receipt','next_membership_number','reset_all_test_data','reset_membership_counters','reset_receipt_counters','verify_membership','collection_stats','collections_by_method','daily_registrations','membership_stats','monthly_collections','monthly_registrations')
 loop
  if p.lanname='plpgsql' then
   body:=pg_get_functiondef(p.oid);
   guarded:=regexp_replace(body,'(?im)^begin[[:blank:]\r]*$',E'begin\n  perform mucosa_security.require_staff(' || case when p.proname like 'reset_%' then 'true' else 'false' end || ');');
   if guarded=body then raise exception 'Could not guard function %',p.oid::regprocedure; end if;
   execute guarded;
  elsif p.lanname='sql' then
   execute format('alter function %s security invoker',p.oid::regprocedure);
  else
   raise exception 'Unexpected language of %',p.oid::regprocedure;
  end if;
  execute format('revoke execute on function %s from public,anon',p.oid::regprocedure);
  execute format('grant execute on function %s to authenticated',p.oid::regprocedure);
 end loop;
end $$;
commit;
