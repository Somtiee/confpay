/*
 * The employee portal: payslips, a fuller record of one's own payments and paydays, announcements,
 * and being told about each step of a payday.
 *
 * - A payslip is written by the database once a payment of a pay run is final and its amount was
 *   checked. It is a copy of what was approved, with names as they were that day, and never changes.
 * - Everything here that says what someone earns is ciphertext or the amount of their own payment, and
 *   is only given to that person, by functions that look up who is asking. Nobody names a user.
 *
 * Undo with supabase/rollback/20270103000000_employee_portal.sql.
 */
begin;

-- Payslips --------------------------------------------------------------------------------------

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete cascade,
  run_item_id uuid not null unique references public.payroll_run_items (id) on delete cascade,
  transfer_id uuid not null unique references public.payment_transfers (id) on delete cascade,

  -- As it was on the day it was paid.
  organisation_name text not null,
  person text not null,
  classification public.member_role not null,
  job_title text,
  department text,
  staff_number text,
  run_name text not null,
  kind text not null,
  frequency text,
  -- The date the schedule's rule gives, before weekends and holidays move it.
  cycle_date date,
  pay_date date not null,
  asset text not null,
  -- Regular pay, bonus and adjustment, as approved. Sealed by the app's server for this person.
  sealed text not null,
  note text,
  created_at timestamptz not null default now()
);
create index payslips_worker_idx on public.payslips (worker_id, pay_date desc);

alter table public.payslips enable row level security;
-- No policy on purpose: my_payslips() and my_payslip() are the only way in.
revoke all on public.payslips from anon, authenticated;

create function private.issue_payslip(target_transfer uuid) returns uuid
language sql security definer set search_path = ''
as $$
  insert into public.payslips (
    organisation_id, worker_id, run_item_id, transfer_id, organisation_name, person, classification,
    job_title, department, staff_number, run_name, kind, frequency, cycle_date, pay_date, asset,
    sealed, note
  )
  select r.organisation_id, w.id, i.id, t.id, o.name, private.worker_label(w), w.classification,
    w.job_title, w.department, w.staff_number, r.name, r.kind, plan.frequency, r.cycle_date,
    r.pay_date, r.asset, i.sealed, i.note
  from public.payment_transfers t
  join public.payroll_batch_items b on b.payment_item_id = t.item_id
  join public.payroll_run_items i on i.id = b.run_item_id
  join public.payroll_runs r on r.id = i.run_id
  join public.organisations o on o.id = r.organisation_id
  join public.workers w on w.id = i.worker_id
  left join public.payroll_plans plan on plan.id = r.plan_id
  where t.id = target_transfer and t.status = 'confirmed' and t.amount_checked_at is not null
    and i.sealed is not null
  on conflict do nothing
  returning id;
$$;

create function private.guard_payslip() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  raise exception 'payslip_final';
end;
$$;
create trigger payslips_guard before update on public.payslips
  for each row execute function private.guard_payslip();

-- Announcements ---------------------------------------------------------------------------------

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120 and title = btrim(title)),
  body text not null check (char_length(body) between 1 and 2000 and body = btrim(body)),
  posted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index announcements_organisation_idx on public.announcements (organisation_id, created_at desc);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select (id, organisation_id, title, body, created_at) on public.announcements to authenticated;
create policy "Everyone in an organisation reads its announcements" on public.announcements
  for select to authenticated using (exists (
    select 1 from public.member_roles r where r.organisation_id = announcements.organisation_id
      and r.user_id = (select private.current_user_id())
  ));

alter table public.user_settings add column app_announcements boolean not null default true;

/* As before, with paydays, payslips and announcements following what people chose. */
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
      when 'payday' then coalesce(s.app_payments, true)
      when 'people' then coalesce(s.app_people, true)
      when 'document' then coalesce(s.app_documents, true)
      when 'payslip' then coalesce(s.app_documents, true)
      when 'announcement' then coalesce(s.app_announcements, true)
      else true
    end;
$$;

create function public.post_announcement(target_organisation uuid, heading text, message text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  new_id uuid;
begin
  if not private.runs_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  -- One at a time, so that the limit holds however fast someone clicks.
  perform 1 from public.organisations where id = target_organisation for update;
  if (select count(*) from public.announcements a where a.organisation_id = target_organisation
      and a.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_announcements';
  end if;
  insert into public.announcements (organisation_id, title, body, posted_by)
  values (target_organisation, btrim(heading), btrim(message), caller) returning id into new_id;
  perform private.record(target_organisation, 'announcement.posted',
    jsonb_build_object('title', btrim(heading)));
  perform private.notify(r.user_id, target_organisation, 'announcement.posted',
    jsonb_build_object('title', btrim(heading), 'announcement', new_id))
  from public.member_roles r
  where r.organisation_id = target_organisation and r.workspace = 'employee';
  return new_id;
end;
$$;

create function public.remove_announcement(target_announcement uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  gone public.announcements;
begin
  perform private.require_user();
  select * into gone from public.announcements where id = target_announcement for update;
  if not found or not private.runs_workforce(gone.organisation_id) then
    raise exception 'not_allowed';
  end if;
  delete from public.announcements where id = gone.id;
  delete from public.notifications
  where organisation_id = gone.organisation_id and kind = 'announcement.posted'
    and details ->> 'announcement' = gone.id::text;
  perform private.record(gone.organisation_id, 'announcement.removed',
    jsonb_build_object('title', gone.title));
end;
$$;

-- What someone was paid -------------------------------------------------------------------------

drop function public.my_payments();
/* The payer's address and the amount are not in this list. The first is given for one payment at a
   time, the second is opened with a wallet or asked for by name, below. */
create function public.my_payments() returns table (
  id uuid, organisation_id uuid, reference text, status text, state text, kind text, pay_date date,
  recipient_address text, tx_hash text, encrypted_amount text, block_number bigint,
  started_at timestamptz, confirmed_at timestamptz, payslip_id uuid
)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select t.*, r.organisation_id, r.reference, i.recipient_address, b.run_item_id,
      run.kind as run_kind, run.pay_date
    from public.payment_items i
    join public.payment_requests r on r.id = i.request_id
    join public.payment_transfers t on t.item_id = i.id
    left join public.payroll_batch_items b on b.payment_item_id = i.id
    left join public.payroll_batches batch on batch.id = b.batch_id
    left join public.payroll_runs run on run.id = batch.run_id
    where i.recipient_id = (select private.current_user_id())
      and t.status in ('submitted', 'confirmed', 'short', 'failed', 'extra')
  )
  select m.id, m.organisation_id, m.reference, m.status, case
      when m.status = 'submitted' then 'confirming'
      when m.status = 'confirmed' and m.amount_checked_at is null then 'arrived'
      when m.status = 'confirmed' then 'paid'
      else m.status
    end, coalesce(m.run_kind, 'single'), m.pay_date, m.recipient_address, m.tx_hash,
    m.encrypted_amount, m.block_number, m.started_at, m.confirmed_at, s.id
  from mine m left join public.payslips s on s.transfer_id = m.id
  -- One that did not pay matters until another try did.
  where m.status not in ('short', 'failed') or not exists (
    select 1 from mine later
    where coalesce(later.run_item_id, later.item_id) = coalesce(m.run_item_id, m.item_id)
      and later.started_at > m.started_at
  )
  order by m.started_at desc;
$$;

/* The wallet that paid someone, for that payment. It stands on the public transaction. */
create function public.my_payment_sender(target_transfer uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(t.sent_by, r.treasury_address)
  from public.payment_transfers t
  join public.payment_items i on i.id = t.item_id
  join public.payment_requests r on r.id = i.request_id
  where t.id = target_transfer and i.recipient_id = private.current_user_id();
$$;

/* What the payroll record says someone is paid: for a payment that was sent to them, or for their
   part of a run once it is approved. This is the employer's figure, not one read on the blockchain. */
create function public.my_pay_record(
  target_transfer uuid default null, target_run_item uuid default null
) returns table (worker_id uuid, amount bigint, sealed text, note text)
language sql stable security definer set search_path = ''
as $$
  select ri.worker_id, i.amount, ri.sealed, ri.note
  from public.payment_items i
  join public.payment_requests r on r.id = i.request_id
  left join public.payroll_batch_items b on b.payment_item_id = i.id
  left join public.payroll_run_items ri on ri.id = b.run_item_id
  where i.recipient_id = (select private.current_user_id()) and case
    when target_transfer is not null then exists (
      select 1 from public.payment_transfers t where t.item_id = i.id and t.id = target_transfer
        and t.status in ('submitted', 'confirmed', 'short', 'failed', 'extra')
    )
    else ri.id = target_run_item and ri.excluded_reason is null
      and r.status in ('approved', 'authorised')
  end
  order by r.created_at desc
  limit 1;
$$;

create function public.my_payslips() returns table (
  id uuid, organisation_id uuid, run_name text, kind text, frequency text, cycle_date date,
  pay_date date, transfer_id uuid, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.organisation_id, s.run_name, s.kind, s.frequency, s.cycle_date, s.pay_date,
    s.transfer_id, s.created_at
  from public.payslips s join public.workers w on w.id = s.worker_id
  where w.user_id = (select private.current_user_id())
  order by s.pay_date desc, s.created_at desc;
$$;

/* One payslip in full. Nothing for one that is not theirs, as for one that does not exist. */
create function public.my_payslip(target_payslip uuid) returns table (
  id uuid, organisation_id uuid, worker_id uuid, organisation_name text, person text,
  classification public.member_role, job_title text, department text, staff_number text,
  run_name text, kind text, frequency text, cycle_date date, pay_date date, asset text, sealed text,
  note text, amount bigint, transfer_id uuid, tx_hash text, block_number bigint,
  recipient_address text, confirmed_at timestamptz, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.organisation_id, s.worker_id, s.organisation_name, s.person, s.classification,
    s.job_title, s.department, s.staff_number, s.run_name, s.kind, s.frequency, s.cycle_date,
    s.pay_date, s.asset, s.sealed, s.note, i.amount, t.id, t.tx_hash, t.block_number,
    i.recipient_address, t.confirmed_at, s.created_at
  from public.payslips s
  join public.workers w on w.id = s.worker_id
  join public.payment_transfers t on t.id = s.transfer_id
  join public.payment_items i on i.id = t.item_id
  where s.id = target_payslip and w.user_id = private.current_user_id();
$$;

-- When someone is paid --------------------------------------------------------------------------

drop function public.my_paydays();
/* Someone's own paydays. `today` is the day it is where the organisation is. */
create function public.my_paydays() returns table (
  organisation_id uuid, id uuid, item_id uuid, name text, kind text, pay_date date, stage text,
  frequency text, asset text, today date, time_zone text
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select w.id, w.organisation_id, w.status = 'active' and w.payroll_eligible as takes_part
    from public.workers w
    join public.member_roles r on r.organisation_id = w.organisation_id and r.user_id = w.user_id
      and r.workspace = 'employee'
    where w.user_id = (select private.current_user_id()) and w.status <> 'ended'
  ), found as (
    select r.organisation_id, r.id, i.id as item_id, r.name, r.kind, r.pay_date, case
        when p.state = 'paid' then 'paid'
        when p.state = 'moving' then 'sending'
        when r.status = 'paused' then 'preparing'
        when p.state = 'broken' or r.status = 'failed' then 'failed'
        when r.status = 'partially_completed' then 'delayed'
        when r.status in ('approved', 'execution_queued', 'processing') then 'approved'
        when r.submitted_at is not null then 'approval'
        else 'preparing'
      end as stage, plan.frequency, r.asset
    from me
    join public.payroll_run_items i on i.worker_id = me.id and i.excluded_reason is null
    join public.payroll_runs r on r.id = i.run_id
    left join public.payroll_plans plan on plan.id = r.plan_id
    cross join lateral (select x.state from private.run_progress(r.id) x where x.item_id = i.id) p
    where coalesce(r.held_status, r.status) not in ('draft', 'preparing', 'cancelled', 'rejected')
      and (r.kind = 'regular' or coalesce(r.held_status, r.status) not in ('review_required'))
    union all
    select plan.organisation_id, null, null, plan.name, 'regular', c.pay_date, 'planned',
      plan.frequency, plan.asset
    from me
    join public.payroll_plan_members m on m.worker_id = me.id and me.takes_part
    join public.payroll_plans plan on plan.id = m.plan_id and plan.status = 'active'
    cross join lateral private.plan_cycles(
      plan, greatest(plan.last_cycle + 1, plan.starts_on), plan.resumes_from, 12
    ) c
  )
  select f.organisation_id, f.id, f.item_id, f.name, f.kind, f.pay_date, f.stage, f.frequency,
    f.asset, private.local_day(f.organisation_id, now()), c.time_zone
  from found f join public.payroll_calendars c on c.organisation_id = f.organisation_id
  order by f.pay_date;
$$;

-- Telling people ----------------------------------------------------------------------------------

/* Tells everyone in a run, each once, however often the run goes back and forth. */
create function private.tell_payees(target_run uuid, event text) returns void
language sql security definer set search_path = ''
as $$
  select private.notify(w.user_id, r.organisation_id, event,
    jsonb_build_object('run', r.name, 'date', r.pay_date, 'item', i.id), null)
  from public.payroll_runs r
  join public.payroll_run_items i on i.run_id = r.id and i.excluded_reason is null
  join public.workers w on w.id = i.worker_id and w.status = 'active'
  where r.id = target_run and not exists (
    select 1 from public.notifications n
    where n.user_id = w.user_id and n.kind = event and n.details ->> 'item' = i.id::text
  );
$$;

create function private.tell_run_approved() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.tell_payees(new.id, 'payday.approved');
  return null;
end;
$$;
create trigger payroll_runs_tell_payees after update of status on public.payroll_runs
  for each row when (new.status = 'approved' and old.status <> 'approved')
  execute function private.tell_run_approved();

alter table public.payroll_runs add column announced_at timestamptz;
/* Says once, up to three days ahead, that payday is near. Not for extra pay before it is approved. */
create function private.announce_paydays(at timestamptz default now()) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  near uuid;
  told integer := 0;
begin
  for near in
    update public.payroll_runs r set announced_at = at
    where r.announced_at is null
      and r.pay_date - private.local_day(r.organisation_id, at) between 0 and 3
      and (r.status in ('approved', 'execution_queued') or r.status = 'review_required'
        and r.kind = 'regular')
    returning r.id
  loop
    perform private.tell_payees(near, 'payday.soon');
    told := told + 1;
  end loop;
  return told;
end;
$$;

/* Follows one payment for the person it goes to. */
create or replace function private.notify_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  payee uuid;
  organisation uuid;
  about jsonb;
  run_item uuid;
  payslip uuid;
begin
  select i.recipient_id, r.organisation_id,
    jsonb_build_object('reference', r.reference, 'transfer', new.id), b.run_item_id
  into payee, organisation, about, run_item
  from public.payment_items i join public.payment_requests r on r.id = i.request_id
  left join public.payroll_batch_items b on b.payment_item_id = i.id
  where i.id = new.item_id;

  if old.status <> new.status then
    if new.status = 'submitted' then
      perform private.notify(payee, organisation, 'payment.sending', about, null);
    elsif new.status = 'confirmed' then
      -- What led up to it is old news now.
      update public.notifications set read_at = now()
      where user_id = payee and read_at is null
        and kind in ('payday.soon', 'payday.approved', 'payment.sending')
        and (details ->> 'transfer' = new.id::text or details ->> 'item' = run_item::text);
      perform private.notify(payee, organisation, 'payment.received', about, null);
    elsif new.status in ('failed', 'short') then
      perform private.notify(payee, organisation, 'payment.failed', about, null);
    end if;
  end if;
  if new.status = 'confirmed' and new.amount_checked_at is not null
    and old.amount_checked_at is null then
    payslip := private.issue_payslip(new.id);
    if payslip is not null then
      perform private.notify(payee, organisation, 'payslip.ready',
        about || jsonb_build_object('payslip', payslip), null);
    end if;
  end if;
  return null;
end;
$$;

create function private.welcome_worker() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify(new.accepted_by, new.organisation_id, 'people.welcome',
    jsonb_build_object('organisation', o.name), null)
  from public.organisations o
  where o.id = new.organisation_id and private.workspace_of(new.role) = 'employee';
  return null;
end;
$$;
create trigger invitations_welcome after update on public.invitations
  for each row when (old.accepted_at is null and new.accepted_at is not null)
  execute function private.welcome_worker();

/* Whoever changes where someone is paid can take their pay, so the person always hears of it. */
create function private.tell_payout_changed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  perform private.notify(new.user_id, null, 'security.payout_wallet',
    jsonb_build_object('wallet', new.address, 'first', case when tg_op = 'INSERT' then 'yes' end),
    null);
  return null;
end;
$$;
create trigger personal_wallets_tell after insert or update on public.personal_wallets
  for each row execute function private.tell_payout_changed();

-- What was paid before this, without telling anyone again.
select private.issue_payslip(t.id) from public.payment_transfers t
where t.status = 'confirmed' and t.amount_checked_at is not null;

-- Function grants ---------------------------------------------------------------------------------

revoke all on function
  private.issue_payslip(uuid),
  private.guard_payslip(),
  private.tell_payees(uuid, text),
  private.tell_run_approved(),
  private.announce_paydays(timestamptz),
  private.welcome_worker(),
  private.tell_payout_changed()
from public;
revoke all on function
  public.post_announcement(uuid, text, text),
  public.remove_announcement(uuid),
  public.my_payments(),
  public.my_payment_sender(uuid),
  public.my_pay_record(uuid, uuid),
  public.my_payslips(),
  public.my_payslip(uuid),
  public.my_paydays()
from public, anon, authenticated;
grant execute on function
  public.post_announcement(uuid, text, text),
  public.remove_announcement(uuid),
  public.my_payments(),
  public.my_payment_sender(uuid),
  public.my_pay_record(uuid, uuid),
  public.my_payslips(),
  public.my_payslip(uuid),
  public.my_paydays()
to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('confpay-paydays', '7 * * * *', 'select private.announce_paydays()');
  end if;
end;
$$;

commit;
