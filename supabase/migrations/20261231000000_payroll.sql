/*
 * Payroll: plans that repeat, the runs they prepare, and the way from a run to a payment.
 *
 * - A plan says who is paid, how much and when. private.run_payroll_schedules() prepares its runs.
 *   The database calls it every few minutes by itself (pg_cron), so no browser has to be open.
 * - Preparing moves nothing. A run waits for review, then becomes one ordinary payment request, with
 *   the approvals, the wallet signature and the transfers that every payment already has.
 * - What someone is paid stays ciphertext here, sealed by the app's server like their agreed pay. The
 *   scheduler copies it from the plan to the run without being able to read it.
 *
 * Undo with supabase/rollback/20261231000000_payroll.sql.
 */

-- The organisation's calendar ----------------------------------------------------------------

create table public.payroll_calendars (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  -- Days begin and end here. Checked against the names the database knows when it is saved.
  time_zone text not null default 'UTC',
  -- 1 is Monday, 7 is Sunday.
  working_days smallint[] not null default '{1,2,3,4,5}' check (
    cardinality(working_days) between 1 and 7 and working_days <@ '{1,2,3,4,5,6,7}'::smallint[]
  ),
  updated_at timestamptz not null default now()
);
create trigger payroll_calendars_set_updated_at before update on public.payroll_calendars
  for each row execute function private.set_updated_at();
insert into public.payroll_calendars (organisation_id) select id from public.organisations;

create table public.payroll_holidays (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  day date not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  primary key (organisation_id, day)
);

create function private.add_payroll_calendar() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.payroll_calendars (organisation_id) values (new.id);
  return null;
end;
$$;
create trigger organisations_add_payroll_calendar after insert on public.organisations
  for each row execute function private.add_payroll_calendar();

-- Plans --------------------------------------------------------------------------------------

create table public.payroll_plans (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  -- Who looks after it. They need no extra rights for that, and get none.
  owner_id uuid references public.profiles (id) on delete set null,
  -- The one asset CONFPAY supports. See payrollToken in src/blockchain/network.ts.
  asset text not null default 'cUSDCMock' check (asset = 'cUSDCMock'),
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),

  frequency text not null
    check (frequency in ('weekly', 'fortnightly', 'twice_monthly', 'monthly', 'custom')),
  -- Weekly, fortnightly and custom schedules count from here. The others start in this month.
  starts_on date not null,
  -- Custom: every so many days or months.
  every smallint,
  every_unit text,
  -- Twice a month: two days. 31 is the last day of any month. The first one fits in every month, so
  -- the two never fall together.
  first_day smallint,
  second_day smallint,
  -- Monthly: a day, the last day, the last working day, or such as the second Friday (5 is the last).
  month_rule text,
  month_day smallint,
  month_week smallint,
  month_weekday smallint,
  -- What to do when a date is no working day.
  rolls text not null default 'before' check (rolls in ('before', 'after', 'none')),
  -- So many working days before the pay date the run is prepared, with people as they are then.
  cutoff_days smallint not null default 3 check (cutoff_days between 0 and 15),

  -- Only ever stricter than the organisation's own policy.
  required_approvals smallint not null default 1 check (required_approvals between 1 and 5),
  separate_approver boolean not null default false,

  -- Kept up to date by the database: the last cycle it is done with, and the next one it prepares.
  resumes_from date not null,
  last_cycle date,
  next_cycle date,
  next_pay_date date,
  next_run_at timestamptz,

  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payroll_plans_rule_complete check (case frequency
    when 'custom' then every_unit is not null and every is not null and (
      every_unit = 'day' and every between 2 and 366 or every_unit = 'month' and every between 1 and 12)
    when 'twice_monthly' then first_day is not null and second_day is not null
      and first_day between 1 and 27 and second_day between first_day + 1 and 31
    when 'monthly' then month_rule is not null and case month_rule
      when 'day' then month_day is not null and month_day between 1 and 31
      when 'weekday' then month_week is not null and month_weekday is not null
        and month_week between 1 and 5 and month_weekday between 1 and 7
      else month_rule in ('last_day', 'last_working_day')
    end
    else true
  end)
);
create unique index payroll_plans_name_idx on public.payroll_plans (organisation_id, lower(name))
  where status <> 'archived';
create index payroll_plans_due_idx on public.payroll_plans (next_run_at) where status = 'active';
create trigger payroll_plans_set_updated_at before update on public.payroll_plans
  for each row execute function private.set_updated_at();

create table public.payroll_plan_members (
  plan_id uuid not null references public.payroll_plans (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete cascade,
  -- What they get each time. Null until someone decides.
  sealed text check (char_length(sealed) between 20 and 400),
  set_at timestamptz not null default now(),
  primary key (plan_id, worker_id)
);
create index payroll_plan_members_worker_idx on public.payroll_plan_members (worker_id);

-- Runs ---------------------------------------------------------------------------------------

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  plan_id uuid references public.payroll_plans (id) on delete set null,
  -- The date the plan's rule gives, before weekends and holidays move it. With the plan it names the
  -- cycle, so that a cycle is prepared once, whoever or whatever asks.
  cycle_date date,
  kind text not null
    check (kind in ('regular', 'one_time', 'contractor', 'bonus', 'off_cycle', 'adjustment')),
  -- The finished run that an adjustment corrects.
  corrects_id uuid references public.payroll_runs (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  asset text not null default 'cUSDCMock' check (asset = 'cUSDCMock'),
  cutoff_date date,
  pay_date date not null,
  status text not null default 'draft' check (status in (
    'draft', 'preparing', 'review_required', 'approved', 'execution_queued', 'processing',
    'completed', 'partially_completed', 'failed', 'rejected', 'cancelled', 'paused'
  )),
  -- Where a run on hold goes back to.
  held_status text,
  -- Set while the run is out for approval or further. Nobody edits it then.
  submitted_at timestamptz,
  -- The schedule was due, but the scheduler was not running. Prepared as soon as it was.
  late boolean not null default false,
  required_approvals smallint not null default 1 check (required_approvals between 1 and 5),
  separate_approver boolean not null default false,
  -- Goes up with every edit. Whoever saves or submits says which version they looked at.
  version integer not null default 1,
  -- Null when the scheduler prepared it.
  created_by uuid references public.profiles (id) on delete set null,
  -- Made up by the browser, so that a second click does not make a second run.
  request_key uuid,
  -- When people were told that payday has come and it is not paid.
  reminded_at timestamptz,
  closed_reason text check (char_length(closed_reason) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'paused') = (held_status is not null)),
  check (corrects_id is null or kind = 'adjustment'),
  constraint payroll_runs_one_per_cycle unique (plan_id, cycle_date)
);
create unique index payroll_runs_request_key_idx on public.payroll_runs (organisation_id, request_key);
create index payroll_runs_organisation_idx on public.payroll_runs (organisation_id, pay_date desc);
create index payroll_runs_corrects_idx on public.payroll_runs (corrects_id);
create trigger payroll_runs_set_updated_at before update on public.payroll_runs
  for each row execute function private.set_updated_at();

/* Where amounts came from when they were not typed. The file itself is not kept. */
create table public.payroll_imports (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs (id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  rows_read integer not null check (rows_read between 1 and 5000),
  rows_used integer not null check (rows_used between 0 and rows_read),
  imported_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payroll_imports_run_idx on public.payroll_imports (run_id);

create table public.payroll_run_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs (id) on delete cascade,
  worker_id uuid references public.workers (id) on delete set null,
  -- Their name when they were added, for when the record is gone.
  person text not null,
  -- Regular pay, bonus and adjustment together. Null until someone decides.
  sealed text check (char_length(sealed) between 20 and 400),
  -- When the regular amount was last decided, to compare with later changes of agreed pay.
  set_at timestamptz not null default now(),
  -- Why there is a bonus or an adjustment.
  note text check (char_length(note) between 1 and 200),
  -- Left out of this run, and why.
  excluded_reason text check (char_length(excluded_reason) between 1 and 200),
  -- Null when the scheduler did.
  excluded_by uuid references public.profiles (id) on delete set null,
  import_id uuid references public.payroll_imports (id) on delete set null
);
create unique index payroll_run_items_worker_idx on public.payroll_run_items (run_id, worker_id);
create index payroll_run_items_person_idx on public.payroll_run_items (worker_id);

/* One attempt at paying a run: its execution. `id` is the execution identifier. A run gets another
   batch only for people the earlier ones did not pay. */
create table public.payroll_batches (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs (id) on delete cascade,
  number smallint not null,
  request_id uuid not null unique references public.payment_requests (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (run_id, number)
);
create table public.payroll_batch_items (
  payment_item_id uuid primary key references public.payment_items (id) on delete cascade,
  batch_id uuid not null references public.payroll_batches (id) on delete cascade,
  run_item_id uuid not null references public.payroll_run_items (id) on delete cascade,
  unique (batch_id, run_item_id)
);
create index payroll_batch_items_run_item_idx on public.payroll_batch_items (run_item_id);

create table public.payroll_run_events (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.payroll_runs (id) on delete cascade,
  from_status text,
  to_status text not null,
  /* Tells "to review" from "out for approval", which share a status. */
  submitted boolean not null default false,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payroll_run_events_run_idx on public.payroll_run_events (run_id, id);

/* One row: when the scheduler last ran. Without it nobody would notice that it stopped. */
create table private.payroll_scheduler (
  only_row boolean primary key default true check (only_row),
  last_ran_at timestamptz,
  failures integer not null default 0
);
insert into private.payroll_scheduler default values;

-- Payments -----------------------------------------------------------------------------------

alter table public.payment_requests
  -- Someone other than the person who asked has to approve, whatever the organisation's policy is.
  add column separate_approver boolean not null default false;

create or replace function private.has_enough_approvals(request public.payment_requests)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) >= greatest(request.required_approvals, max(p.required_approvals))
  from public.payment_policies p
  join public.payment_decisions d on d.request_id = request.id and d.approved
  join public.member_roles r on r.organisation_id = p.organisation_id and r.user_id = d.user_id
    and r.role in ('owner', 'admin')
  where p.organisation_id = request.organisation_id
    and (p.requester_may_approve and not request.separate_approver
      or d.user_id is distinct from request.requested_by);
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
  if approve and request.requested_by = caller and (request.separate_approver or not (
    select requester_may_approve from public.payment_policies
    where organisation_id = request.organisation_id
  )) then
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

-- Who may do what ----------------------------------------------------------------------------

/* Preparing payroll means seeing what people are paid, so it takes both. */
create function private.prepares_payroll(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.runs_workforce(target_organisation) and private.reads_pay(target_organisation);
$$;

-- When people are paid -----------------------------------------------------------------------
-- src/features/payroll/recurrence.ts does the same sums for the preview in the browser. The tests
-- compare the two over years of every kind of schedule.

create function private.is_working_day(target_organisation uuid, day date) returns boolean
language sql stable security definer set search_path = ''
as $$
  select extract(isodow from day)::smallint = any (c.working_days) and not exists (
    select 1 from public.payroll_holidays h where h.organisation_id = c.organisation_id and h.day = $2
  )
  from public.payroll_calendars c where c.organisation_id = target_organisation;
$$;

/* The day itself if people work then, or else the nearest one in a direction: 1 or -1. */
create function private.nearest_working_day(target_organisation uuid, day date, direction integer)
returns date
language plpgsql stable security definer set search_path = ''
as $$
begin
  for step in 0..60 loop
    if private.is_working_day(target_organisation, day + step * direction) then
      return day + step * direction;
    end if;
  end loop;
  return day;
end;
$$;

/* The date the plan's rule gives for its nth cycle, from 0. A day a month does not have becomes its
   last one, and the next month goes back to the chosen day. */
create function private.nominal_date(plan public.payroll_plans, n integer) returns date
language plpgsql immutable set search_path = ''
as $$
declare
  month date;
  last date;
  day date;
begin
  case plan.frequency
    when 'weekly' then return plan.starts_on + 7 * n;
    when 'fortnightly' then return plan.starts_on + 14 * n;
    when 'custom' then
      if plan.every_unit = 'day' then return plan.starts_on + plan.every * n; end if;
      return (plan.starts_on + make_interval(months => plan.every * n))::date;
    else
      month := (date_trunc('month', plan.starts_on::timestamp) + make_interval(
        months => case plan.frequency when 'monthly' then n else n / 2 end))::date;
      last := (month + interval '1 month' - interval '1 day')::date;
  end case;
  if plan.frequency = 'twice_monthly' then
    return least(month + (case when n % 2 = 0 then plan.first_day else plan.second_day end) - 1, last);
  end if;
  case plan.month_rule
    when 'day' then return least(month + plan.month_day - 1, last);
    when 'weekday' then
      day := month + (plan.month_weekday - extract(isodow from month)::integer + 7) % 7
        + 7 * (plan.month_week - 1);
      return case when day > last then day - 7 else day end;
    else return last;
  end case;
end;
$$;

/* The plan's next cycles: those whose nominal date is not before `floor` and whose pay date is not
   before `today`. */
create function private.plan_cycles(
  plan public.payroll_plans, floor date, today date, how_many integer
) returns table (cycle_date date, pay_date date, cutoff_date date, run_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  zone text;
  step integer := case plan.frequency when 'weekly' then 7 when 'fortnightly' then 14
    when 'custom' then case plan.every_unit when 'day' then plan.every end end;
  -- Schedules that count days can be years old. There is no need to walk through all of it.
  n integer := coalesce(greatest((floor - plan.starts_on) / step, 0), 0);
  found_so_far integer := 0;
begin
  select c.time_zone into zone from public.payroll_calendars c
  where c.organisation_id = plan.organisation_id;
  for tries in 1..2000 loop
    exit when found_so_far >= how_many;
    cycle_date := private.nominal_date(plan, n);
    n := n + 1;
    continue when cycle_date < floor or cycle_date < plan.starts_on;
    pay_date := case
      when plan.month_rule = 'last_working_day' and plan.frequency = 'monthly' or plan.rolls = 'before'
        then private.nearest_working_day(plan.organisation_id, cycle_date, -1)
      when plan.rolls = 'after' then private.nearest_working_day(plan.organisation_id, cycle_date, 1)
      else cycle_date
    end;
    continue when pay_date < today;
    cutoff_date := pay_date;
    for back in 1..plan.cutoff_days loop
      cutoff_date := private.nearest_working_day(plan.organisation_id, cutoff_date - 1, -1);
    end loop;
    -- The day begins where the organisation is, whatever its clocks do.
    run_at := cutoff_date::timestamp at time zone zone;
    found_so_far := found_so_far + 1;
    return next;
  end loop;
end;
$$;

create function private.local_day(target_organisation uuid, at timestamptz) returns date
language sql stable security definer set search_path = ''
as $$
  select (at at time zone c.time_zone)::date
  from public.payroll_calendars c where c.organisation_id = target_organisation;
$$;

/* Works out what a plan prepares next. */
create function private.plan_ahead(target_plan uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.payroll_plans;
  coming record;
begin
  select * into plan from public.payroll_plans where id = target_plan;
  if plan.status = 'active' then
    select * into coming from private.plan_cycles(
      plan, greatest(plan.last_cycle + 1, plan.starts_on), plan.resumes_from, 1
    );
  else
    select null::date as cycle_date, null::date as pay_date, null::timestamptz as run_at into coming;
  end if;
  update public.payroll_plans set
    next_cycle = coming.cycle_date, next_pay_date = coming.pay_date, next_run_at = coming.run_at
  where id = target_plan;
end;
$$;

-- What a run may become ----------------------------------------------------------------------

create function private.guard_payroll_run() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = old.status then return new; end if;
  if not new.status = any (case old.status
    when 'draft' then array['preparing', 'cancelled', 'paused']
    when 'preparing' then array['review_required']
    when 'review_required' then array['approved', 'rejected', 'cancelled', 'paused', 'preparing',
      'partially_completed']
    when 'rejected' then array['preparing', 'review_required', 'cancelled']
    when 'approved' then array['execution_queued', 'review_required', 'cancelled', 'paused',
      'partially_completed']
    when 'execution_queued' then array['processing', 'review_required', 'cancelled', 'paused',
      'partially_completed']
    when 'processing'
      then array['completed', 'partially_completed', 'failed', 'execution_queued', 'review_required']
    when 'partially_completed' then array['processing', 'completed', 'preparing']
    when 'failed' then array['processing', 'preparing', 'cancelled', 'review_required']
    when 'paused' then array[old.held_status, 'cancelled']
    -- Completed and cancelled runs stay what they are. A correction is a run of its own.
    else '{}'::text[]
  end) then
    raise exception 'run_state' using detail = old.status || ' to ' || new.status;
  end if;
  return new;
end;
$$;
create trigger payroll_runs_guard before update of status on public.payroll_runs
  for each row execute function private.guard_payroll_run();

create function private.keep_payroll_run_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := private.current_user_id();
begin
  if tg_op = 'UPDATE' and old.status = new.status
    and (old.submitted_at is null) = (new.submitted_at is null) then
    return null;
  end if;
  if new.status = 'execution_queued' then
    select a.user_id into actor from public.payroll_batches b
    join public.payment_authorisations a on a.request_id = b.request_id
    where b.run_id = new.id order by b.number desc limit 1;
  end if;
  insert into public.payroll_run_events (run_id, from_status, to_status, submitted, actor_id)
  values (new.id, case tg_op when 'UPDATE' then old.status end, new.status,
    new.submitted_at is not null, actor);

  if new.status in ('completed', 'partially_completed', 'failed') then
    perform private.record(new.organisation_id, 'payroll.' || new.status,
      jsonb_build_object('run', new.name), null, actor);
    perform private.notify_roles(new.organisation_id,
      array['owner', 'admin', 'payroll_manager']::public.member_role[], 'payroll.' || new.status,
      jsonb_build_object('run', new.name, 'id', new.id), actor);
  end if;
  return null;
end;
$$;
create trigger payroll_runs_keep_event after insert or update of status on public.payroll_runs
  for each row execute function private.keep_payroll_run_event();

/* Whether the people and amounts of a run may still change. */
create function private.is_editable(run public.payroll_runs) returns boolean
language sql immutable set search_path = ''
as $$
  select run.submitted_at is null
    and run.status in ('draft', 'preparing', 'review_required', 'rejected');
$$;

create function private.guard_payroll_run_item() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs;
begin
  select * into run from public.payroll_runs
  where id = case tg_op when 'DELETE' then old.run_id else new.run_id end;
  -- No run: it is being deleted, and its items with it.
  if run.id is null or private.is_editable(run) then
    return case tg_op when 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and (new.sealed, new.run_id, new.note) is not distinct from
    (old.sealed, old.run_id, old.note)
    and (new.worker_id is null or new.worker_id = old.worker_id)
    -- Someone who could not be paid can be left out afterwards, which is a decision of its own.
    and (new.excluded_reason is not distinct from old.excluded_reason
      or old.excluded_reason is null and run.status in ('partially_completed', 'failed'))
  then
    return new;
  end if;
  raise exception 'run_locked';
end;
$$;
create trigger payroll_run_items_guard before insert or update or delete on public.payroll_run_items
  for each row execute function private.guard_payroll_run_item();

-- Following the payment ----------------------------------------------------------------------

/* What became of everyone in a run, over all its batches. */
create function private.run_progress(target_run uuid) returns table (
  item_id uuid, state text
)
language sql stable security definer set search_path = ''
as $$
  select i.id, coalesce((
    select case
      when bool_or(t.status = 'confirmed' and t.amount_checked_at is not null) then 'paid'
      when bool_or(t.status in ('sending', 'submitted', 'confirmed')) then 'moving'
      when bool_or(t.status in ('failed', 'short')) then 'broken'
    end
    from public.payroll_batch_items b
    join public.payment_transfers t on t.item_id = b.payment_item_id
    where b.run_item_id = i.id
  ), 'waiting')
  from public.payroll_run_items i
  where i.run_id = target_run and i.excluded_reason is null;
$$;

/* Gives a run the state its payment is in. Nothing else sets these states, so a run can only be
   "completed" when the payment service found every transfer on chain and the amounts were checked. */
create function private.follow_payment(target_run uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs;
  request public.payment_requests;
  paid integer;
  moving integer;
  broken integer;
  waiting integer;
  next_status text;
begin
  select * into run from public.payroll_runs where id = target_run for update;
  -- While it is being prepared, the function that does so has the say.
  if not found or run.status in ('preparing', 'paused', 'cancelled', 'completed') then return; end if;
  select r.* into request from public.payroll_batches b
  join public.payment_requests r on r.id = b.request_id
  where b.run_id = run.id order by b.number desc limit 1;
  if request.id is null then return; end if;

  select count(*) filter (where p.state = 'paid'), count(*) filter (where p.state = 'moving'),
    count(*) filter (where p.state = 'broken'), count(*) filter (where p.state = 'waiting')
  into paid, moving, broken, waiting from private.run_progress(run.id) p;

  next_status := case
    when paid > 0 and moving + broken + waiting = 0 then 'completed'
    when moving > 0 then 'processing'
    -- Called off, or left lying too long. What was paid stays paid; the rest can be prepared again.
    when request.status in ('rejected', 'cancelled') or request.expires_at <= now() then case
      when paid > 0 then 'partially_completed'
      when request.status = 'rejected' then 'rejected'
      else 'review_required'
    end
    when request.status = 'pending' then 'review_required'
    when request.status = 'approved' then 'approved'
    when paid + broken = 0 then 'execution_queued'
    when waiting > 0 then 'processing'
    when paid > 0 then 'partially_completed'
    else 'failed'
  end;
  update public.payroll_runs set
    submitted_at = case
      when request.status in ('rejected', 'cancelled') or request.expires_at <= now() and moving = 0
        then null
      else submitted_at
    end,
    status = next_status
  where id = run.id
    and (status <> next_status or submitted_at is not null);
end;
$$;

create function private.follow_payment_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status <> new.status then
    perform private.follow_payment(b.run_id) from public.payroll_batches b where b.request_id = new.id;
  end if;
  return null;
end;
$$;
create trigger payment_requests_follow after update of status on public.payment_requests
  for each row execute function private.follow_payment_request();

create function private.follow_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.follow_payment(b.run_id)
  from public.payroll_batch_items i join public.payroll_batches b on b.id = i.batch_id
  where i.payment_item_id = new.item_id;
  return null;
end;
$$;
create trigger payment_transfers_follow after insert or update on public.payment_transfers
  for each row execute function private.follow_payment_transfer();

/* A run on hold is not signed for and not sent, and nobody is paid twice for the same run. */
create function private.guard_payroll_authorisation() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.payroll_batches b join public.payroll_runs r on r.id = b.run_id
    where b.request_id = new.request_id and r.status in ('paused', 'cancelled')
  ) then
    raise exception 'run_on_hold';
  end if;
  return new;
end;
$$;
create trigger payment_authorisations_guard_run before insert on public.payment_authorisations
  for each row execute function private.guard_payroll_authorisation();

create function private.guard_payroll_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  item public.payroll_run_items;
  run public.payroll_runs;
begin
  select i.* into item from public.payroll_batch_items b
  join public.payroll_run_items i on i.id = b.run_item_id where b.payment_item_id = new.item_id;
  if item.id is null then return new; end if;
  select * into run from public.payroll_runs where id = item.run_id for update;
  if run.status in ('paused', 'cancelled') then raise exception 'run_on_hold'; end if;
  if item.excluded_reason is not null then raise exception 'run_left_out'; end if;
  if exists (
    select 1 from public.payroll_batch_items b
    join public.payment_transfers t on t.item_id = b.payment_item_id
    where b.run_item_id = item.id and t.status in ('sending', 'submitted', 'confirmed')
  ) then
    raise exception 'transfer_exists';
  end if;
  return new;
end;
$$;
create trigger payment_transfers_guard_run before insert on public.payment_transfers
  for each row execute function private.guard_payroll_transfer();

-- Preparing runs by schedule -----------------------------------------------------------------

/* Prepares one cycle: everyone in the plan, with the amounts it holds. People who cannot take part
   are listed as left out, with the reason. Returns null when the cycle is there already. */
create function private.prepare_cycle(
  plan public.payroll_plans, cycle_date date, pay_date date, cutoff_date date, late boolean, actor uuid
) returns uuid
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  new_run uuid;
  about jsonb;
begin
  insert into public.payroll_runs (
    organisation_id, plan_id, cycle_date, kind, name, cutoff_date, pay_date, status, late,
    required_approvals, separate_approver, created_by
  ) values (
    plan.organisation_id, plan.id, $2, 'regular', plan.name || ', ' || to_char($3, 'FMDD Mon YYYY'),
    $4, $3, 'preparing', $5, plan.required_approvals, plan.separate_approver, actor
  ) on conflict on constraint payroll_runs_one_per_cycle do nothing returning id into new_run;
  if new_run is null then return null; end if;

  insert into public.payroll_run_items (run_id, worker_id, person, sealed, set_at, excluded_reason)
  select new_run, w.id, private.worker_label(w), m.sealed, m.set_at, case
      when w.status = 'invited' then 'Had not joined yet'
      when w.status = 'suspended' then 'Was suspended'
      when not w.payroll_eligible then 'Is left out of payroll'
    end
  from public.payroll_plan_members m join public.workers w on w.id = m.worker_id
  where m.plan_id = plan.id and w.status <> 'ended';
  update public.payroll_runs set status = 'review_required' where id = new_run;

  select jsonb_build_object('run', r.name) into about from public.payroll_runs r where r.id = new_run;
  perform private.record(plan.organisation_id, 'payroll.prepared', about, null, actor);
  perform private.notify_roles(plan.organisation_id,
    array['owner', 'admin', 'payroll_manager']::public.member_role[], 'payroll.prepared',
    about || jsonb_build_object('id', new_run, 'late', case when $5 then 'yes' end), actor);
  return new_run;
end;
$$;

/* Prepares every cycle of a plan that is due. If the scheduler stood still for a while, none is
   skipped: preparing moves no money, and a person can cancel what is not needed. */
create function private.prepare_due_cycles(target_plan uuid, at timestamptz) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.payroll_plans;
  cycle record;
  made integer := 0;
begin
  for round in 1..60 loop
    select * into plan from public.payroll_plans where id = target_plan;
    exit when plan.status <> 'active' or plan.next_run_at is null or plan.next_run_at > at;
    select * into cycle from private.plan_cycles(plan, plan.next_cycle, plan.resumes_from, 1);
    if private.prepare_cycle(
      plan, cycle.cycle_date, cycle.pay_date, cycle.cutoff_date,
      private.local_day(plan.organisation_id, at) > greatest(cycle.cutoff_date, plan.resumes_from), null
    ) is not null then
      made := made + 1;
    end if;
    update public.payroll_plans set last_cycle = cycle.cycle_date where id = plan.id;
    perform private.plan_ahead(plan.id);
  end loop;
  return made;
end;
$$;

/* What the scheduler does each time. Two at once share the work: a plan one holds, the other skips.
   A plan that fails does not stop the others, and is tried again next time. */
create function private.run_payroll_schedules(at timestamptz default now()) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  due uuid;
  lapsed uuid;
  waiting public.payroll_runs;
  made integer := 0;
  failed integer := 0;
begin
  for due in
    select id from public.payroll_plans where status = 'active' and next_run_at <= at
    order by next_run_at limit 200 for update skip locked
  loop
    begin
      made := made + private.prepare_due_cycles(due, at);
    exception when others then
      failed := failed + 1;
      raise warning 'payroll plan % could not be prepared: %', due, sqlerrm;
    end;
  end loop;

  -- Requests that ran out while nobody looked.
  for lapsed in
    select r.id from public.payroll_runs r
    where r.submitted_at is not null and r.status in ('review_required', 'approved',
      'execution_queued', 'processing', 'partially_completed', 'failed')
      and (select q.expires_at <= at from public.payroll_batches b
        join public.payment_requests q on q.id = b.request_id
        where b.run_id = r.id order by b.number desc limit 1)
    limit 200
  loop
    perform private.follow_payment(lapsed);
  end loop;

  -- Payday has come and it is not paid. Said once.
  for waiting in
    update public.payroll_runs r set reminded_at = at
    where r.reminded_at is null and r.status in ('review_required', 'approved', 'execution_queued')
      -- One that is prepared on payday itself has just been announced.
      and r.cutoff_date is distinct from r.pay_date
      and r.pay_date <= private.local_day(r.organisation_id, at)
    returning r.*
  loop
    perform private.notify_roles(waiting.organisation_id,
      array['owner', 'admin', 'payroll_manager']::public.member_role[], 'payroll.due',
      jsonb_build_object('run', waiting.name, 'id', waiting.id), null);
  end loop;

  update private.payroll_scheduler set last_ran_at = at, failures = failed;
  return made;
end;
$$;

-- Actions for signed-in people ---------------------------------------------------------------

create function public.save_payroll_calendar(
  target_organisation uuid, zone text, days smallint[], holidays jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_user();
  if not private.has_role(target_organisation, array['owner', 'admin']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = zone) then
    raise exception 'unknown_time_zone';
  end if;
  if jsonb_array_length(holidays) > 200 then raise exception 'too_many_holidays'; end if;

  -- What was due under the old calendar is prepared under it.
  perform private.prepare_due_cycles(p.id, now()) from public.payroll_plans p
  where p.organisation_id = target_organisation and p.status = 'active';
  update public.payroll_calendars set
    time_zone = zone, working_days = array(select distinct unnest(days) order by 1)
  where organisation_id = target_organisation;
  delete from public.payroll_holidays where organisation_id = target_organisation;
  insert into public.payroll_holidays (organisation_id, day, name)
  select target_organisation, (h ->> 'day')::date, btrim(h ->> 'name')
  from jsonb_array_elements(holidays) h;
  perform private.plan_ahead(p.id) from public.payroll_plans p
  where p.organisation_id = target_organisation and p.status = 'active';
  perform private.record(target_organisation, 'payroll_calendar.changed');
end;
$$;

/* Creates a plan, or replaces what one says. `rule` holds the columns of the schedule, `members` a
   list of {worker, sealed}. Runs that are already prepared do not change. */
create function public.save_payroll_plan(
  target_organisation uuid, target_plan uuid, plan_name text, plan_owner uuid, rule jsonb,
  approvals integer, someone_else_approves boolean, members jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  plan public.payroll_plans;
  before public.payroll_plans;
  is_new boolean := target_plan is null;
begin
  if not private.prepares_payroll(target_organisation) then raise exception 'not_allowed'; end if;
  if not exists (
    select 1 from public.member_roles r where r.organisation_id = target_organisation
      and r.user_id = plan_owner and r.role in ('owner', 'admin', 'payroll_manager')
  ) then
    raise exception 'plan_owner_unknown';
  end if;
  if jsonb_array_length(members) > 200 then raise exception 'too_many_people'; end if;

  if is_new then
    plan.id := gen_random_uuid();
    plan.organisation_id := target_organisation;
    plan.status := 'active';
    plan.asset := 'cUSDCMock';
    plan.created_by := caller;
    plan.created_at := now();
    plan.updated_at := now();
  else
    perform 1 from public.payroll_plans p
    where p.id = target_plan and p.organisation_id = target_organisation for update;
    if not found then raise exception 'not_allowed'; end if;
    perform private.prepare_due_cycles(target_plan, now());
    select * into plan from public.payroll_plans p where p.id = target_plan;
    if plan.status = 'archived' then raise exception 'plan_archived'; end if;
  end if;
  before := plan;

  plan.name := btrim(plan_name);
  plan.owner_id := plan_owner;
  plan.frequency := rule ->> 'frequency';
  plan.starts_on := (rule ->> 'starts_on')::date;
  plan.every := (rule ->> 'every')::smallint;
  plan.every_unit := rule ->> 'every_unit';
  plan.first_day := (rule ->> 'first_day')::smallint;
  plan.second_day := (rule ->> 'second_day')::smallint;
  plan.month_rule := rule ->> 'month_rule';
  plan.month_day := (rule ->> 'month_day')::smallint;
  plan.month_week := (rule ->> 'month_week')::smallint;
  plan.month_weekday := (rule ->> 'month_weekday')::smallint;
  plan.rolls := rule ->> 'rolls';
  plan.cutoff_days := (rule ->> 'cutoff_days')::smallint;
  plan.required_approvals := approvals;
  plan.separate_approver := someone_else_approves;
  -- A new rule counts from today. It does not make up dates of its own in the past.
  if is_new or (plan.frequency, plan.starts_on, plan.every, plan.every_unit, plan.first_day,
      plan.second_day, plan.month_rule, plan.month_day, plan.month_week, plan.month_weekday, plan.rolls)
    is distinct from (before.frequency, before.starts_on, before.every, before.every_unit,
      before.first_day, before.second_day, before.month_rule, before.month_day, before.month_week,
      before.month_weekday, before.rolls)
  then
    plan.resumes_from := private.local_day(target_organisation, now());
  end if;

  if is_new then
    insert into public.payroll_plans values (plan.*);
  else
    update public.payroll_plans p set
      name = plan.name, owner_id = plan.owner_id, frequency = plan.frequency,
      starts_on = plan.starts_on, every = plan.every, every_unit = plan.every_unit,
      first_day = plan.first_day, second_day = plan.second_day, month_rule = plan.month_rule,
      month_day = plan.month_day, month_week = plan.month_week, month_weekday = plan.month_weekday,
      rolls = plan.rolls, cutoff_days = plan.cutoff_days,
      required_approvals = plan.required_approvals, separate_approver = plan.separate_approver,
      resumes_from = plan.resumes_from
    where p.id = plan.id;
  end if;

  if exists (
    select 1 from jsonb_array_elements(members) m where not exists (
      select 1 from public.workers w where w.id = (m ->> 'worker')::uuid
        and w.organisation_id = target_organisation and w.status <> 'ended'
    )
  ) then
    raise exception 'person_unknown';
  end if;
  delete from public.payroll_plan_members p where p.plan_id = plan.id and not exists (
    select 1 from jsonb_array_elements(members) m where (m ->> 'worker')::uuid = p.worker_id
  );
  insert into public.payroll_plan_members as p (plan_id, worker_id, sealed)
  select plan.id, (m ->> 'worker')::uuid, m ->> 'sealed' from jsonb_array_elements(members) m
  on conflict (plan_id, worker_id) do update set
    sealed = excluded.sealed,
    set_at = case when p.sealed is distinct from excluded.sealed then now() else p.set_at end;

  perform private.plan_ahead(plan.id);
  perform private.record(target_organisation,
    case when is_new then 'plan.created' else 'plan.changed' end,
    jsonb_build_object('plan', plan.name));
  return plan.id;
exception
  when unique_violation then raise exception 'plan_name_taken';
  when check_violation or not_null_violation then raise exception 'plan_invalid';
end;
$$;

/* Pausing stops new runs; dates that pass meanwhile are not made up. Runs already prepared stay. */
create function public.set_payroll_plan_status(target_plan uuid, new_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.payroll_plans;
begin
  perform private.require_user();
  select * into plan from public.payroll_plans where id = target_plan for update;
  if not found or not private.runs_workforce(plan.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if new_status is null or new_status not in ('active', 'paused', 'archived')
    or plan.status = 'archived' then
    raise exception 'plan_archived';
  end if;
  if plan.status = new_status then return; end if;
  perform private.prepare_due_cycles(plan.id, now());
  update public.payroll_plans set
    status = new_status,
    resumes_from = private.local_day(plan.organisation_id, now())
  where id = plan.id;
  perform private.plan_ahead(plan.id);
  perform private.record(plan.organisation_id,
    'plan.' || case new_status when 'active' then 'resumed' else new_status end,
    jsonb_build_object('plan', plan.name));
end;
$$;

/* Prepares the next cycle now instead of at its cut-off. The scheduler then leaves it alone. */
create function public.prepare_next_cycle(target_plan uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  plan public.payroll_plans;
  cycle record;
  new_run uuid;
begin
  select * into plan from public.payroll_plans where id = target_plan for update;
  if not found or not private.prepares_payroll(plan.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if plan.status <> 'active' or plan.next_cycle is null then raise exception 'plan_not_active'; end if;
  select * into cycle from private.plan_cycles(plan, plan.next_cycle, plan.resumes_from, 1);
  new_run := private.prepare_cycle(
    plan, cycle.cycle_date, cycle.pay_date, cycle.cutoff_date, false, caller
  );
  if new_run is null then
    select id into new_run from public.payroll_runs
    where plan_id = plan.id and cycle_date = cycle.cycle_date;
  end if;
  update public.payroll_plans set last_cycle = cycle.cycle_date where id = plan.id;
  perform private.plan_ahead(plan.id);
  return new_run;
end;
$$;

/* A run outside any schedule. The same key gives the same run, however often it is sent. */
create function public.create_payroll_run(
  target_organisation uuid, key uuid, run_kind text, run_name text, due date,
  corrected uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  new_run uuid;
begin
  if not private.prepares_payroll(target_organisation) then raise exception 'not_allowed'; end if;
  if key is null or run_kind is null or run_kind = 'regular' then raise exception 'run_invalid'; end if;
  if run_kind = 'adjustment' and not exists (
    select 1 from public.payroll_runs r where r.id = corrected
      and r.organisation_id = target_organisation and r.status in ('completed', 'partially_completed')
  ) then
    raise exception 'run_not_finished';
  end if;
  if due < private.local_day(target_organisation, now()) then raise exception 'pay_date_passed'; end if;

  insert into public.payroll_runs (
    organisation_id, kind, name, pay_date, corrects_id, created_by, request_key
  ) values (
    target_organisation, run_kind, btrim(run_name), due,
    case run_kind when 'adjustment' then corrected end, caller, key
  ) on conflict (organisation_id, request_key) do nothing returning id into new_run;
  if new_run is null then
    select id into new_run from public.payroll_runs
    where organisation_id = target_organisation and request_key = key;
    return new_run;
  end if;
  perform private.record(target_organisation, 'payroll.created',
    jsonb_build_object('run', btrim(run_name)));
  return new_run;
exception when check_violation or not_null_violation then
  raise exception 'run_invalid';
end;
$$;

/* Holds a run and the payment it is in, in the order the payment functions take them. */
create function private.hold_run(target_run uuid) returns public.payroll_runs
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs;
begin
  perform 1 from public.payment_requests q where q.id = (
    select b.request_id from public.payroll_batches b where b.run_id = target_run
    order by b.number desc limit 1
  ) for update;
  select * into run from public.payroll_runs where id = target_run for update;
  return run;
end;
$$;

/* Saves the people and amounts of a run: `items` is the whole list, each {worker, sealed, note,
   excluded}. `source` describes the file they came from, if they did. */
create function public.save_payroll_run(
  target_run uuid, seen_version integer, run_name text, due date, items jsonb,
  source jsonb default null
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  run public.payroll_runs := private.hold_run(target_run);
  imported uuid;
  today date;
begin
  if run.id is null or not private.prepares_payroll(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if not private.is_editable(run) then raise exception 'run_locked'; end if;
  if run.version <> seen_version then raise exception 'run_changed'; end if;
  if jsonb_array_length(items) > 200 then raise exception 'too_many_people'; end if;
  today := private.local_day(run.organisation_id, now());
  if due < today and due <> run.pay_date then raise exception 'pay_date_passed'; end if;
  if exists (
    select 1 from jsonb_array_elements(items) i where not exists (
      select 1 from public.workers w where w.id = (i ->> 'worker')::uuid
        and w.organisation_id = run.organisation_id
        and (w.status <> 'ended' or exists (select 1 from public.payroll_run_items x
          where x.run_id = run.id and x.worker_id = w.id))
    )
  ) then
    raise exception 'person_unknown';
  end if;
  -- Nobody a plan put in its run disappears without a word. They can be left out, with a reason.
  if run.kind = 'regular' and exists (
    select 1 from public.payroll_run_items x
    join public.payroll_plan_members m on m.plan_id = run.plan_id and m.worker_id = x.worker_id
    where x.run_id = run.id and not exists (
      select 1 from jsonb_array_elements(items) i where (i ->> 'worker')::uuid = x.worker_id
    )
  ) then
    raise exception 'reason_missing';
  end if;

  if source is not null then
    insert into public.payroll_imports (run_id, file_name, file_hash, rows_read, rows_used, imported_by)
    values (run.id, source ->> 'file_name', source ->> 'file_hash', (source ->> 'rows_read')::integer,
      (source ->> 'rows_used')::integer, caller)
    returning id into imported;
    perform private.record(run.organisation_id, 'payroll.imported',
      jsonb_build_object('run', run.name, 'file', source ->> 'file_name'));
  end if;

  delete from public.payroll_run_items x where x.run_id = run.id and not exists (
    select 1 from jsonb_array_elements(items) i where (i ->> 'worker')::uuid = x.worker_id
  );
  insert into public.payroll_run_items as x (
    run_id, worker_id, person, sealed, note, excluded_reason, excluded_by, import_id
  )
  select run.id, w.id, private.worker_label(w), i ->> 'sealed', nullif(btrim(i ->> 'note'), ''),
    nullif(btrim(i ->> 'excluded'), ''),
    case when nullif(btrim(i ->> 'excluded'), '') is not null then caller end,
    case when (i ->> 'imported')::boolean then imported end
  from jsonb_array_elements(items) i join public.workers w on w.id = (i ->> 'worker')::uuid
  on conflict (run_id, worker_id) do update set
    sealed = excluded.sealed,
    set_at = case when x.sealed is distinct from excluded.sealed then now() else x.set_at end,
    note = excluded.note,
    excluded_reason = excluded.excluded_reason,
    excluded_by = case when x.excluded_reason is not distinct from excluded.excluded_reason
      then x.excluded_by else excluded.excluded_by end,
    import_id = coalesce(excluded.import_id, x.import_id);

  update public.payroll_runs set
    name = btrim(run_name), pay_date = due, version = version + 1,
    status = case status when 'rejected' then 'review_required' else status end
  where id = run.id returning version into run.version;
  return run.version;
exception when check_violation or not_null_violation or unique_violation then
  raise exception 'run_invalid';
end;
$$;

/* Sends a run for approval: turns everyone who is not left out, and not paid by an earlier batch,
   into one payment request. `items` holds {item, recipient, address, amount}; the server opened the
   sealed amounts of version `seen_version` to make it. Everything here happens, or nothing does. */
create function public.submit_payroll_run(
  target_run uuid, seen_version integer, payment_hash text, payment_salt text, items jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  run public.payroll_runs := private.hold_run(target_run);
  earlier public.payment_requests;
  new_request uuid;
  new_batch uuid;
begin
  if run.id is null or not private.prepares_payroll(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if run.version <> seen_version then raise exception 'run_changed'; end if;
  if run.status not in ('draft', 'review_required', 'rejected', 'partially_completed', 'failed')
    or run.status in ('draft', 'review_required', 'rejected') and run.submitted_at is not null then
    raise exception 'run_submitted';
  end if;
  if run.status in ('partially_completed', 'failed') and exists (
    select 1 from private.run_progress(run.id) p where p.state = 'moving'
  ) then
    raise exception 'run_moving';
  end if;
  -- Exactly the people who are still to be paid: nobody extra, nobody forgotten, nobody twice.
  if (select array_agg(p.item_id order by p.item_id) from private.run_progress(run.id) p
      where p.state <> 'paid')
    is distinct from
    (select array_agg((i ->> 'item')::uuid order by (i ->> 'item')::uuid)
      from jsonb_array_elements(items) i)
  then
    raise exception 'run_changed';
  end if;
  if exists (
    select 1 from jsonb_array_elements(items) i
    join public.payroll_run_items x on x.id = (i ->> 'item')::uuid
    join public.workers w on w.id = x.worker_id
    where w.user_id is distinct from (i ->> 'recipient')::uuid
  ) or exists (select 1 from public.payroll_run_items x where x.run_id = run.id
    and x.excluded_reason is null and x.worker_id is null) then
    raise exception 'recipient_unverified';
  end if;

  -- What is left of an earlier attempt must not be paid as well.
  select q.* into earlier from public.payroll_batches b
  join public.payment_requests q on q.id = b.request_id
  where b.run_id = run.id order by b.number desc limit 1;
  update public.payroll_runs set status = 'preparing', submitted_at = null where id = run.id;
  update public.payment_requests set status = 'cancelled'
  where id = earlier.id and status in ('pending', 'approved', 'authorised');

  new_request := public.request_payment(
    run.organisation_id, run.name, payment_hash, payment_salt,
    (select jsonb_agg(i - 'item') from jsonb_array_elements(items) i)
  );
  update public.payment_requests set
    required_approvals = greatest(required_approvals, run.required_approvals),
    separate_approver = run.separate_approver,
    -- Long enough to be approved early and paid on the day.
    expires_at = greatest(expires_at, least(run.pay_date + interval '7 days', now() + interval '45 days'))
  where id = new_request;
  insert into public.payroll_batches (run_id, number, request_id, created_by)
  select run.id, coalesce(max(b.number), 0) + 1, new_request, caller
  from public.payroll_batches b where b.run_id = run.id
  returning id into new_batch;
  insert into public.payroll_batch_items (payment_item_id, batch_id, run_item_id)
  select p.id, new_batch, (i ->> 'item')::uuid
  from jsonb_array_elements(items) i join public.payment_items p
    on p.request_id = new_request and p.recipient_id = (i ->> 'recipient')::uuid;

  update public.payroll_runs set status = 'review_required', submitted_at = now(), reminded_at = null
  where id = run.id;
  perform private.record(run.organisation_id, 'payroll.submitted', jsonb_build_object('run', run.name));
  return new_batch;
end;
$$;

/* Takes a run back from approval, so that it can be changed. */
create function public.withdraw_payroll_run(target_run uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs := private.hold_run(target_run);
begin
  perform private.require_user();
  if run.id is null or not private.runs_workforce(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if run.submitted_at is null or run.status not in ('review_required', 'approved', 'execution_queued')
  then
    raise exception 'run_state';
  end if;
  perform public.cancel_payment(b.request_id) from public.payroll_batches b where b.run_id = run.id
  order by b.number desc limit 1;
  perform private.record(run.organisation_id, 'payroll.withdrawn', jsonb_build_object('run', run.name));
end;
$$;

/* Ends a run that will not be paid. Not possible once anything has been sent for it. */
create function public.cancel_payroll_run(target_run uuid, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs := private.hold_run(target_run);
begin
  perform private.require_user();
  if run.id is null or not private.runs_workforce(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from private.run_progress(run.id) p where p.state in ('paid', 'moving')) then
    raise exception 'run_moving';
  end if;
  if coalesce(btrim(reason), '') = '' then raise exception 'reason_missing'; end if;
  update public.payroll_runs set
    status = 'cancelled', held_status = null, submitted_at = null,
    closed_reason = left(btrim(reason), 300)
  where id = run.id;
  perform public.cancel_payment(q.id) from public.payroll_batches b
  join public.payment_requests q on q.id = b.request_id
  where b.run_id = run.id and q.status in ('pending', 'approved', 'authorised');
  perform private.record(run.organisation_id, 'payroll.cancelled',
    jsonb_build_object('run', run.name, 'reason', left(btrim(reason), 300)));
end;
$$;

/* Puts a run on hold or takes it off. While on hold nobody can sign for it or send it. */
create function public.hold_payroll_run(target_run uuid, held boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs := private.hold_run(target_run);
begin
  perform private.require_user();
  if run.id is null or not private.runs_workforce(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if held = (run.status = 'paused') then return; end if;
  if held then
    update public.payroll_runs set held_status = status, status = 'paused' where id = run.id;
  else
    update public.payroll_runs set status = held_status, held_status = null where id = run.id;
    -- It may have been approved, rejected or called off meanwhile.
    perform private.follow_payment(run.id);
  end if;
  perform private.record(run.organisation_id, case when held then 'payroll.held' else 'payroll.resumed' end,
    jsonb_build_object('run', run.name));
end;
$$;

/* Gives up on paying someone in a run that is otherwise finished. */
create function public.leave_out_unpaid(target_item uuid, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  item public.payroll_run_items;
  run public.payroll_runs;
begin
  select * into item from public.payroll_run_items where id = target_item;
  run := private.hold_run(item.run_id);
  if run.id is null or not private.prepares_payroll(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(reason), '') = '' then raise exception 'reason_missing'; end if;
  if run.status not in ('partially_completed', 'failed') or not exists (
    select 1 from private.run_progress(run.id) p
    where p.item_id = item.id and p.state in ('broken', 'waiting')
  ) then
    raise exception 'run_state';
  end if;
  if not exists (select 1 from private.run_progress(run.id) p where p.item_id <> item.id) then
    raise exception 'run_empty';
  end if;
  update public.payroll_run_items set excluded_reason = left(btrim(reason), 200), excluded_by = caller
  where id = item.id;
  perform private.follow_payment(run.id);
  perform private.record(run.organisation_id, 'payroll.left_out',
    jsonb_build_object('run', run.name, 'person', item.person));
end;
$$;

-- Reading ------------------------------------------------------------------------------------

/* The sealed amounts of a run or a plan, for those who may read pay. */
create function public.open_payroll_run(target_run uuid) returns table (item_id uuid, sealed text)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.sealed from public.payroll_run_items i join public.payroll_runs r on r.id = i.run_id
  where r.id = target_run and i.sealed is not null and private.reads_pay(r.organisation_id);
$$;
create function public.open_payroll_plan(target_plan uuid) returns table (worker_id uuid, sealed text)
language sql stable security definer set search_path = ''
as $$
  select m.worker_id, m.sealed from public.payroll_plan_members m
  join public.payroll_plans p on p.id = m.plan_id
  where p.id = target_plan and m.sealed is not null and private.reads_pay(p.organisation_id);
$$;

/* What a person should look at before sending a run on, besides whether everyone can be paid. */
create function public.payroll_run_flags(target_run uuid) returns table (item_id uuid, flag text)
language sql stable security definer set search_path = ''
as $$
  select i.id, f.flag
  from public.payroll_runs r
  join public.payroll_run_items i on i.run_id = r.id and i.excluded_reason is null
  cross join lateral (
    -- Their agreed pay was changed after this amount was decided.
    select 'pay_changed' as flag where exists (
      select 1 from public.compensation c where c.worker_id = i.worker_id and c.created_at > i.set_at
    )
    union all
    -- Another run of the same kind pays them within three days.
    select 'paid_twice' where exists (
      select 1 from public.payroll_run_items o join public.payroll_runs x on x.id = o.run_id
      where o.worker_id = i.worker_id and o.excluded_reason is null and x.id <> r.id
        and x.kind = r.kind and x.status not in ('draft', 'rejected', 'cancelled')
        and x.pay_date between r.pay_date - 3 and r.pay_date + 3
    )
  ) f
  where r.id = target_run and private.reads_workforce(r.organisation_id);
$$;

/* Pay dates still to come, for the calendar. Cycles that are prepared already are runs by then. */
create function public.upcoming_pay_dates(target_organisation uuid, how_many integer default 6)
returns table (plan_id uuid, cycle_date date, pay_date date, cutoff_date date, run_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.id, c.cycle_date, c.pay_date, c.cutoff_date, c.run_at
  from public.payroll_plans p
  cross join lateral private.plan_cycles(
    p, greatest(p.last_cycle + 1, p.starts_on), p.resumes_from, least(greatest(how_many, 1), 60)
  ) c
  where p.organisation_id = target_organisation and p.status = 'active'
    and private.reads_workforce(target_organisation)
  order by c.pay_date, p.name;
$$;

/* When the scheduler last ran. Null means it never has. */
create function public.payroll_scheduler_last_ran() returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select last_ran_at from private.payroll_scheduler where private.current_user_id() is not null;
$$;

/* Someone's own paydays: what is being prepared for them, and what their plans hold next. No
   amounts, nothing about anyone else, and no word about extra pay before it is approved. */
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

-- Notifications ------------------------------------------------------------------------------

/* As before, with payroll following what people chose for payments. */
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

-- Row level security -------------------------------------------------------------------------
-- The employer side reads. Nobody writes to these tables directly: every change is a function above.

alter table public.payroll_calendars enable row level security;
alter table public.payroll_holidays enable row level security;
alter table public.payroll_plans enable row level security;
alter table public.payroll_plan_members enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_run_items enable row level security;
alter table public.payroll_imports enable row level security;
alter table public.payroll_batches enable row level security;
alter table public.payroll_batch_items enable row level security;
alter table public.payroll_run_events enable row level security;

revoke all on public.payroll_calendars, public.payroll_holidays, public.payroll_plans,
  public.payroll_plan_members, public.payroll_runs, public.payroll_run_items, public.payroll_imports,
  public.payroll_batches, public.payroll_batch_items, public.payroll_run_events
from anon, authenticated;
grant select on public.payroll_calendars, public.payroll_holidays, public.payroll_plans,
  public.payroll_runs, public.payroll_imports, public.payroll_batches, public.payroll_batch_items,
  public.payroll_run_events
to authenticated;
-- Everything but the ciphertext. open_payroll_run() and open_payroll_plan() give that out.
grant select (plan_id, worker_id, set_at) on public.payroll_plan_members to authenticated;
grant select (id, run_id, worker_id, person, set_at, note, excluded_reason, excluded_by, import_id)
  on public.payroll_run_items to authenticated;

create policy "The employer side reads its calendar" on public.payroll_calendars
  for select to authenticated using (private.reads_workforce(organisation_id));
create policy "The employer side reads its holidays" on public.payroll_holidays
  for select to authenticated using (private.reads_workforce(organisation_id));
create policy "The employer side reads its plans" on public.payroll_plans
  for select to authenticated using (private.reads_workforce(organisation_id));
create policy "Whoever reads a plan reads who is in it" on public.payroll_plan_members
  for select to authenticated
  using (exists (select 1 from public.payroll_plans p where p.id = plan_id));
create policy "The employer side reads its runs" on public.payroll_runs
  for select to authenticated using (private.reads_workforce(organisation_id));
create policy "Whoever reads a run reads who is in it" on public.payroll_run_items
  for select to authenticated using (exists (select 1 from public.payroll_runs r where r.id = run_id));
create policy "Whoever reads a run reads its imports" on public.payroll_imports
  for select to authenticated using (exists (select 1 from public.payroll_runs r where r.id = run_id));
create policy "Whoever reads a run reads its batches" on public.payroll_batches
  for select to authenticated using (exists (select 1 from public.payroll_runs r where r.id = run_id));
create policy "Whoever reads a batch reads what it holds" on public.payroll_batch_items
  for select to authenticated
  using (exists (select 1 from public.payroll_batches b where b.id = batch_id));
create policy "Whoever reads a run reads its history" on public.payroll_run_events
  for select to authenticated using (exists (select 1 from public.payroll_runs r where r.id = run_id));

-- Function grants ----------------------------------------------------------------------------

revoke all on all functions in schema private from public;
revoke all on function
  public.save_payroll_calendar(uuid, text, smallint[], jsonb),
  public.save_payroll_plan(uuid, uuid, text, uuid, jsonb, integer, boolean, jsonb),
  public.set_payroll_plan_status(uuid, text),
  public.prepare_next_cycle(uuid),
  public.create_payroll_run(uuid, uuid, text, text, date, uuid),
  public.save_payroll_run(uuid, integer, text, date, jsonb, jsonb),
  public.submit_payroll_run(uuid, integer, text, text, jsonb),
  public.withdraw_payroll_run(uuid),
  public.cancel_payroll_run(uuid, text),
  public.hold_payroll_run(uuid, boolean),
  public.leave_out_unpaid(uuid, text),
  public.open_payroll_run(uuid),
  public.open_payroll_plan(uuid),
  public.payroll_run_flags(uuid),
  public.upcoming_pay_dates(uuid, integer),
  public.payroll_scheduler_last_ran(),
  public.my_paydays()
from public, anon, authenticated;
grant execute on function
  public.save_payroll_calendar(uuid, text, smallint[], jsonb),
  public.save_payroll_plan(uuid, uuid, text, uuid, jsonb, integer, boolean, jsonb),
  public.set_payroll_plan_status(uuid, text),
  public.prepare_next_cycle(uuid),
  public.create_payroll_run(uuid, uuid, text, text, date, uuid),
  public.save_payroll_run(uuid, integer, text, date, jsonb, jsonb),
  public.submit_payroll_run(uuid, integer, text, text, jsonb),
  public.withdraw_payroll_run(uuid),
  public.cancel_payroll_run(uuid, text),
  public.hold_payroll_run(uuid, boolean),
  public.leave_out_unpaid(uuid, text),
  public.open_payroll_run(uuid),
  public.open_payroll_plan(uuid),
  public.payroll_run_flags(uuid),
  public.upcoming_pay_dates(uuid, integer),
  public.payroll_scheduler_last_ran(),
  public.my_paydays()
to authenticated;

-- The scheduler ------------------------------------------------------------------------------

/* Supabase Cron runs inside the database. A database without it (the tests use one) has no
   scheduler, and the Schedules page says so. Naming the job again replaces it. */
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'confpay-payroll', '*/5 * * * *', 'select private.run_payroll_schedules()'
    );
    perform cron.schedule('confpay-payroll-tidy', '17 3 * * *',
      $job$delete from cron.job_run_details where end_time < now() - interval '7 days'$job$);
  end if;
end;
$$;
