/*
 * Undoes supabase/migrations/20270103000000_employee_portal.sql. Payslips and announcements are
 * deleted. Payslips can be made again from the runs by applying the migration once more;
 * announcements cannot.
 */
begin;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'confpay-paydays';
  end if;
end;
$$;

drop trigger personal_wallets_tell on public.personal_wallets;
drop trigger invitations_welcome on public.invitations;
drop trigger payroll_runs_tell_payees on public.payroll_runs;
drop function private.tell_payout_changed(), private.welcome_worker(), private.tell_run_approved(),
  private.announce_paydays(timestamptz), private.tell_payees(uuid, text);
drop function public.post_announcement(uuid, text, text), public.remove_announcement(uuid),
  public.my_payment_sender(uuid), public.my_pay_record(uuid, uuid), public.my_payslips(),
  public.my_payslip(uuid), public.my_payments(), public.my_paydays();

-- The app before this has no words for these.
delete from public.notifications where split_part(kind, '.', 1) in ('payday', 'payslip', 'announcement')
  or kind in ('payment.sending', 'payment.failed', 'people.welcome', 'security.payout_wallet');

-- As they were in 20261229000000_workforce.sql.
create or replace function private.notify_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status <> new.status and new.status = 'confirmed' then
    perform private.notify(i.recipient_id, r.organisation_id, 'payment.received',
      jsonb_build_object('reference', r.reference), null)
    from public.payment_items i join public.payment_requests r on r.id = i.request_id
    where i.id = new.item_id;
  end if;
  return null;
end;
$$;

create function public.my_payments() returns table (
  id uuid, organisation_id uuid, reference text, status text, recipient_address text, tx_hash text,
  encrypted_amount text, block_number bigint, started_at timestamptz, confirmed_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, r.organisation_id, r.reference, t.status, i.recipient_address, t.tx_hash,
    t.encrypted_amount, t.block_number, t.started_at, t.confirmed_at
  from public.payment_items i
  join public.payment_requests r on r.id = i.request_id
  join public.payment_transfers t on t.item_id = i.id
  where i.recipient_id = (select private.current_user_id())
    and t.status in ('submitted', 'confirmed')
  order by t.started_at desc;
$$;

-- As they were in 20261231000000_payroll.sql.
create function public.my_paydays() returns table (
  organisation_id uuid, id uuid, name text, kind text, pay_date date, stage text, frequency text
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select w.id, w.organisation_id from public.workers w
    join public.member_roles r on r.organisation_id = w.organisation_id and r.user_id = w.user_id
      and r.workspace = 'employee'
    where w.user_id = (select private.current_user_id()) and w.status <> 'ended'
  )
  select r.organisation_id, r.id, r.name, r.kind, r.pay_date, case
      when p.state = 'paid' then 'paid'
      when p.state = 'moving' then 'sending'
      when r.status in ('partially_completed', 'failed') then 'delayed'
      when r.status in ('approved', 'execution_queued', 'processing') then 'approved'
      else 'preparing'
    end, plan.frequency
  from me
  join public.payroll_run_items i on i.worker_id = me.id and i.excluded_reason is null
  join public.payroll_runs r on r.id = i.run_id
  left join public.payroll_plans plan on plan.id = r.plan_id
  cross join lateral (select x.state from private.run_progress(r.id) x where x.item_id = i.id) p
  where coalesce(r.held_status, r.status) not in ('draft', 'preparing', 'cancelled', 'rejected')
    and (r.kind = 'regular' or coalesce(r.held_status, r.status) not in ('review_required'))
  union all
  select plan.organisation_id, null, plan.name, 'regular', c.pay_date, 'planned', plan.frequency
  from me
  join public.payroll_plan_members m on m.worker_id = me.id
  join public.payroll_plans plan on plan.id = m.plan_id and plan.status = 'active'
  cross join lateral private.plan_cycles(
    plan, greatest(plan.last_cycle + 1, plan.starts_on), plan.resumes_from, 6
  ) c
  order by 5;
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
      when 'payroll' then coalesce(s.app_payments, true)
      when 'people' then coalesce(s.app_people, true)
      when 'document' then coalesce(s.app_documents, true)
      else true
    end;
$$;

revoke all on function public.my_payments(), public.my_paydays() from public, anon, authenticated;
grant execute on function public.my_payments(), public.my_paydays() to authenticated;

drop function private.issue_payslip(uuid);
drop table public.payslips, public.announcements;
drop function private.guard_payslip();
alter table public.user_settings drop column app_announcements;
alter table public.payroll_runs drop column announced_at;

commit;
