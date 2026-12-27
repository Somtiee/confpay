/*
 * Undoes supabase/migrations/20261231000000_payroll.sql. It deletes payroll plans, runs, their history
 * and the calendar. Payments made for a run stay, as payments of their own.
 */
begin;

-- The scheduler first, so that it does not call what is no longer there. The extension stays: other
-- things may use it.
do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job
    where jobname in ('confpay-payroll', 'confpay-payroll-tidy');
  end if;
end;
$$;

drop trigger organisations_add_payroll_calendar on public.organisations;
drop trigger payment_requests_follow on public.payment_requests;
drop trigger payment_transfers_follow on public.payment_transfers;
drop trigger payment_transfers_guard_run on public.payment_transfers;
drop trigger payment_authorisations_guard_run on public.payment_authorisations;

drop function public.save_payroll_calendar(uuid, text, smallint[], jsonb);
drop function public.save_payroll_plan(uuid, uuid, text, uuid, jsonb, integer, boolean, jsonb);
drop function public.set_payroll_plan_status(uuid, text);
drop function public.prepare_next_cycle(uuid);
drop function public.create_payroll_run(uuid, uuid, text, text, date, uuid);
drop function public.save_payroll_run(uuid, integer, text, date, jsonb, jsonb);
drop function public.submit_payroll_run(uuid, integer, text, text, jsonb);
drop function public.withdraw_payroll_run(uuid);
drop function public.cancel_payroll_run(uuid, text);
drop function public.hold_payroll_run(uuid, boolean);
drop function public.leave_out_unpaid(uuid, text);
drop function public.open_payroll_run(uuid);
drop function public.open_payroll_plan(uuid);
drop function public.payroll_run_flags(uuid);
drop function public.upcoming_pay_dates(uuid, integer);
drop function public.payroll_scheduler_last_ran();
drop function public.my_paydays();

drop table public.payroll_run_events, public.payroll_batch_items, public.payroll_batches,
  public.payroll_run_items, public.payroll_imports, public.payroll_runs, public.payroll_plan_members,
  public.payroll_plans, public.payroll_holidays, public.payroll_calendars, private.payroll_scheduler
cascade;

-- Those that took a row of a dropped table went with it.
drop function private.run_payroll_schedules(timestamptz);
drop function private.prepare_due_cycles(uuid, timestamptz);
drop function private.guard_payroll_transfer();
drop function private.guard_payroll_authorisation();
drop function private.follow_payment_transfer();
drop function private.follow_payment_request();
drop function private.follow_payment(uuid);
drop function private.run_progress(uuid);
drop function private.guard_payroll_run_item();
drop function private.keep_payroll_run_event();
drop function private.guard_payroll_run();
drop function private.plan_ahead(uuid);
drop function private.local_day(uuid, timestamptz);
drop function private.nearest_working_day(uuid, date, integer);
drop function private.is_working_day(uuid, date);
drop function private.prepares_payroll(uuid);
drop function private.add_payroll_calendar();

create or replace function private.has_enough_approvals(request public.payment_requests) returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) >= greatest(request.required_approvals, max(p.required_approvals))
  from public.payment_policies p
  join public.payment_decisions d on d.request_id = request.id and d.approved
  join public.member_roles r on r.organisation_id = p.organisation_id and r.user_id = d.user_id
    and r.role in ('owner', 'admin')
  where p.organisation_id = request.organisation_id
    and (p.requester_may_approve or d.user_id is distinct from request.requested_by);
$$;

create or replace function public.decide_payment(target_request uuid, approve boolean) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  request public.payment_requests;
  outcome text;
begin
  select * into request from public.payment_requests where id = target_request for update;
  if not found or not private.has_role(
    request.organisation_id, array['owner', 'admin']::public.member_role[]
  ) then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'pending' then raise exception 'payment_decided'; end if;
  if request.expires_at <= now() then raise exception 'payment_expired'; end if;
  if approve and request.requested_by = caller and not (
    select requester_may_approve from public.payment_policies
    where organisation_id = request.organisation_id
  ) then
    raise exception 'own_payment';
  end if;

  insert into public.payment_decisions (request_id, user_id, approved)
  values (request.id, caller, approve) on conflict do nothing;
  if not found then raise exception 'payment_decided'; end if;
  outcome := case
    when not approve then 'rejected'
    when private.has_enough_approvals(request) then 'approved'
    else 'pending'
  end;
  update public.payment_requests set status = outcome where id = request.id;
  return outcome;
end;
$$;

create or replace function private.notify(
  target_user uuid, target_organisation uuid, event text, event_details jsonb default '{}',
  actor uuid default private.current_user_id()
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, organisation_id, kind, details)
  select target_user, target_organisation, event, jsonb_strip_nulls(event_details)
  from (select 1) one left join public.user_settings s on s.user_id = target_user
  where target_user is not null and target_user is distinct from actor
    and case split_part(event, '.', 1)
      when 'payment' then coalesce(s.app_payments, true)
      when 'people' then coalesce(s.app_people, true)
      when 'document' then coalesce(s.app_documents, true)
      else true
    end;
$$;

alter table public.payment_requests drop column separate_approver;

commit;
