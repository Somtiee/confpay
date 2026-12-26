/*
 * The workforce: employment records, agreed pay, documents, notifications and settings.
 *
 * What this adds to the tables that were there:
 *   - workers holds what an employer records about someone. Access still comes from member_roles alone;
 *     triggers keep the two in step.
 *   - personal_wallets and treasury_wallets stay the current addresses. payment_destination_history
 *     keeps every earlier one.
 *   - Agreed pay is encrypted by the app's server before it gets here (src/server/sealed.ts). The
 *     database can say who may open it, not what it says.
 *
 * Undo with supabase/rollback/20261229000000_workforce.sql. See docs/DATA_CLASSIFICATION.md.
 */

-- Settings -----------------------------------------------------------------------------------

/* Someone's own choices. No row means the defaults. */
create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  theme text check (theme in ('light', 'dark', 'system')),
  -- How long a sign-in lasts.
  session_hours integer not null default 24 check (session_hours in (1, 8, 24)),
  app_payments boolean not null default true,
  app_people boolean not null default true,
  app_documents boolean not null default true,
  -- Kept for when CONFPAY can send email. Nothing depends on them.
  email_payments boolean not null default false,
  email_people boolean not null default false,
  email_documents boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger user_settings_set_updated_at before update on public.user_settings
  for each row execute function private.set_updated_at();

create table public.organisation_settings (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  -- Owners and payroll managers read agreed pay. The others only when an owner says so.
  admins_read_pay boolean not null default false,
  auditors_read_pay boolean not null default false,
  -- Whether a pay wallet someone chose has to be approved before it can be paid.
  approve_payout_wallets boolean not null default false,
  notify_approvers boolean not null default true,
  notify_wallet_changes boolean not null default true,
  email_invitations boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger organisation_settings_set_updated_at before update on public.organisation_settings
  for each row execute function private.set_updated_at();
insert into public.organisation_settings (organisation_id) select id from public.organisations;

create function private.add_organisation_settings() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.organisation_settings (organisation_id) values (new.id);
  return null;
end;
$$;
create trigger organisations_add_settings after insert on public.organisations
  for each row execute function private.add_organisation_settings();

-- Who may do what ----------------------------------------------------------------------------

create function private.reads_workforce(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(
    target_organisation, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  );
$$;

create function private.runs_workforce(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(
    target_organisation, array['owner', 'admin', 'payroll_manager']::public.member_role[]
  );
$$;

create function private.reads_pay(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(target_organisation, array['owner', 'payroll_manager']::public.member_role[])
    or exists (
      select 1 from public.organisation_settings s where s.organisation_id = target_organisation and (
        s.admins_read_pay and private.has_role(s.organisation_id, array['admin']::public.member_role[])
        or s.auditors_read_pay
          and private.has_role(s.organisation_id, array['auditor']::public.member_role[])
      )
    );
$$;

/* Nobody but an owner changes their own employment, pay or eligibility. */
create function private.may_edit_worker(target_organisation uuid, worker_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.runs_workforce(target_organisation) and (
    worker_user is distinct from (select private.current_user_id())
    or private.has_role(target_organisation, array['owner']::public.member_role[])
  );
$$;

-- Employment records -------------------------------------------------------------------------

/* One per employment. Someone who leaves and is hired again gets a new one; the old one stays. */
create table public.workers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  -- Null until the invited wallet has accepted.
  user_id uuid references public.profiles (id) on delete set null,
  -- The wallet they were invited with. Not where they are paid: only they choose that.
  wallet_address text check (wallet_address ~ '^0x[0-9a-fA-F]{40}$'),
  classification public.member_role not null check (classification in ('employee', 'contractor')),
  status text not null default 'invited'
    check (status in ('invited', 'active', 'suspended', 'ended')),
  full_name text check (char_length(full_name) between 1 and 120),
  contact_email text check (contact_email ~ '^[^@\s]+@[^@\s]+$' and char_length(contact_email) <= 254),
  staff_number text check (char_length(staff_number) between 1 and 40),
  job_title text check (char_length(job_title) between 1 and 120),
  department text check (char_length(department) between 1 and 80),
  employment_basis text
    check (employment_basis in ('full_time', 'part_time', 'fixed_term', 'temporary')),
  start_date date,
  end_date date,
  -- Null follows the organisation's own cycle.
  pay_frequency text
    check (pay_frequency in ('weekly', 'fortnightly', 'twice_monthly', 'monthly')),
  payroll_eligible boolean not null default true,
  -- The pay wallet the organisation has approved. It counts only while it is the one they chose.
  approved_payout_address text check (approved_payout_address ~ '^0x[0-9a-fA-F]{40}$'),
  approved_payout_by uuid references public.profiles (id) on delete set null,
  approved_payout_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workers_dates_in_order check (end_date >= start_date)
);
create unique index workers_one_per_wallet
  on public.workers (organisation_id, lower(wallet_address)) where status <> 'ended';
create unique index workers_one_per_person
  on public.workers (organisation_id, user_id) where status <> 'ended';
create unique index workers_one_per_staff_number
  on public.workers (organisation_id, lower(staff_number)) where status <> 'ended';
create index workers_user_id_idx on public.workers (user_id);
create trigger workers_set_updated_at before update on public.workers
  for each row execute function private.set_updated_at();

alter table public.invitations
  add column worker_id uuid references public.workers (id) on delete set null;
create index invitations_worker_id_idx on public.invitations (worker_id);

-- Everyone already here, or already invited, gets a record.
insert into public.workers (organisation_id, user_id, wallet_address, classification, status, created_at)
select r.organisation_id, r.user_id, m.wallet_address, r.role, 'active', r.granted_at
from public.member_roles r join public.organisation_members m using (organisation_id, user_id)
where r.workspace = 'employee';
insert into public.workers (organisation_id, wallet_address, classification, created_by, created_at)
select i.organisation_id, i.wallet_address, i.role, i.invited_by, i.created_at
from public.invitations i
where i.accepted_at is null and i.revoked_at is null and i.wallet_address is not null
  and private.workspace_of(i.role) = 'employee'
on conflict do nothing;
update public.invitations i set worker_id = w.id
from public.workers w
where w.organisation_id = i.organisation_id and lower(w.wallet_address) = lower(i.wallet_address)
  and private.workspace_of(i.role) = 'employee' and i.revoked_at is null;

/* Keeps one spelling of each department: "engineering" joins the "Engineering" that is there. */
create function private.tidy_worker() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.department is distinct from old.department then
    new.department := coalesce(
      (select w.department from public.workers w where w.organisation_id = new.organisation_id
        and lower(w.department) = lower(btrim(new.department)) and w.id <> new.id limit 1),
      nullif(btrim(new.department), '')
    );
  end if;
  return new;
end;
$$;
create trigger workers_tidy before insert or update on public.workers
  for each row execute function private.tidy_worker();

/* What to call someone who may not have an account yet. */
create function private.worker_label(worker public.workers) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select nullif(p.full_name, '') from public.profiles p where p.id = worker.user_id),
    worker.full_name,
    left(worker.wallet_address, 6) || '…' || right(worker.wallet_address, 4), 'Someone'
  );
$$;

-- Agreed pay ---------------------------------------------------------------------------------

/* Every change is a new row, so what was agreed when stays known. The amount is ciphertext. */
create table public.compensation (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  sealed_amount text not null
    check (sealed_amount ~ '^v1\.[A-Za-z0-9_-]{38,}$' and char_length(sealed_amount) <= 200),
  -- What the amount is for: one pay run, a month, a year or an hour.
  unit text not null check (unit in ('run', 'month', 'year', 'hour')),
  effective_from date not null default current_date,
  set_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index compensation_worker_idx
  on public.compensation (worker_id, effective_from desc, created_at desc);

-- Where money goes, over time ----------------------------------------------------------------

create table public.payment_destination_history (
  id bigint generated always as identity primary key,
  purpose text not null check (purpose in ('payout', 'treasury')),
  user_id uuid references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  address text not null,
  chain_id integer not null default 97,
  verified_at timestamptz,
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  check ((purpose = 'payout') = (user_id is not null)),
  check ((purpose = 'treasury') = (organisation_id is not null))
);
create index payment_destination_history_user_idx on public.payment_destination_history (user_id);
create index payment_destination_history_organisation_idx
  on public.payment_destination_history (organisation_id);

create function private.keep_payout_history() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  update public.payment_destination_history set effective_until = now()
  where user_id = new.user_id and effective_until is null;
  insert into public.payment_destination_history (purpose, user_id, address, verified_at)
  select 'payout', new.user_id, new.address, (
    select w.verified_at from public.wallets w where w.user_id = new.user_id
      and lower(w.address) = lower(new.address) and w.status = 'verified'
  );
  return null;
end;
$$;
create trigger personal_wallets_history after insert or update on public.personal_wallets
  for each row execute function private.keep_payout_history();

create function private.keep_treasury_history() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then
    update public.payment_destination_history set verified_at = new.verified_at
    where organisation_id = new.organisation_id and effective_until is null;
    return null;
  end if;
  update public.payment_destination_history set effective_until = now()
  where organisation_id = new.organisation_id and effective_until is null;
  insert into public.payment_destination_history
    (purpose, organisation_id, address, chain_id, verified_at)
  values ('treasury', new.organisation_id, new.address, new.chain_id, new.verified_at);
  return null;
end;
$$;
create trigger treasury_wallets_history after insert or update on public.treasury_wallets
  for each row execute function private.keep_treasury_history();

insert into public.payment_destination_history (purpose, user_id, address, verified_at, effective_from)
select 'payout', p.user_id, p.address, w.verified_at, p.updated_at
from public.personal_wallets p left join public.wallets w
  on w.user_id = p.user_id and lower(w.address) = lower(p.address) and w.status = 'verified';
insert into public.payment_destination_history
  (purpose, organisation_id, address, chain_id, verified_at, effective_from)
select 'treasury', organisation_id, address, chain_id, verified_at, updated_at
from public.treasury_wallets;

/* An employer sees the pay wallets of the time someone has worked for them, and none from before. */
create function private.reads_payout_history(target_user uuid, until timestamptz) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles mine
    join public.organisation_members theirs using (organisation_id)
    where mine.user_id = (select private.current_user_id()) and mine.workspace = 'employer'
      and theirs.user_id = target_user and (until is null or until > theirs.created_at)
  );
$$;

/* Whether an address may be paid, for this person, by this organisation, now. The payment functions
   ask this when a payment is prepared, signed for and sent. */
create or replace function private.is_payout_wallet(
  target_organisation uuid, target_user uuid, target_address text
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.owns_wallet(target_user, target_address) and exists (
    select 1 from public.personal_wallets w
    join public.member_roles r on r.user_id = w.user_id
      and r.organisation_id = target_organisation and r.workspace = 'employee'
    join public.workers p on p.user_id = w.user_id and p.organisation_id = target_organisation
    join public.organisation_settings s on s.organisation_id = p.organisation_id
    where w.user_id = target_user and lower(w.address) = lower(target_address)
      and p.status = 'active' and p.payroll_eligible
      and (not s.approve_payout_wallets or lower(p.approved_payout_address) = lower(target_address))
  );
$$;

-- Documents ----------------------------------------------------------------------------------

/* A document and its versions. The files are in Supabase Storage, encrypted by the app's server,
   under the version's id. Without a worker it belongs to the organisation, such as a pay statement. */
create table public.documents (
  id uuid primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  worker_id uuid references public.workers (id) on delete cascade,
  kind text not null
    check (kind in ('contract', 'payslip', 'statement', 'identity', 'tax', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- Whether the person it is about can open it.
  shared boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (worker_id is not null or not shared)
);
create index documents_organisation_idx on public.documents (organisation_id, created_at desc);
create index documents_worker_idx on public.documents (worker_id, created_at desc);

create table public.document_versions (
  id uuid primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  version integer not null check (version > 0),
  file_name text not null check (char_length(file_name) between 1 and 200),
  media_type text not null check (media_type in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 4194304),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

/* Payslips and statements say what people earn, so they follow the rule for pay. Auditors read those
   when they may read pay, and nothing else about a person. */
create function private.staff_reads_document(document public.documents) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when document.kind in ('payslip', 'statement')
    then private.reads_pay(document.organisation_id)
    else private.runs_workforce(document.organisation_id)
  end;
$$;

create function private.reads_document(document public.documents) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.staff_reads_document(document) or (document.shared and exists (
    select 1 from public.workers w join public.member_roles r
      on r.user_id = w.user_id and r.organisation_id = w.organisation_id and r.workspace = 'employee'
    where w.id = document.worker_id and w.user_id = (select private.current_user_id())
  ));
$$;

create function private.manages_document(document public.documents) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.runs_workforce(document.organisation_id) and private.staff_reads_document(document);
$$;

-- Notifications ------------------------------------------------------------------------------

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  -- The app turns these into words. Amounts never go in here.
  kind text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, id desc);

/* What was emailed, when and how it ended. Not the address, and not what it said. */
create table public.email_deliveries (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  kind text not null,
  status text not null check (status in ('sent', 'failed')),
  error_code text,
  created_at timestamptz not null default now()
);
create index email_deliveries_user_idx on public.email_deliveries (user_id, id desc);

/* Tells someone something, unless they turned that kind off or did it themselves. The kind starts
   with its category. Anything about the security of an account always arrives. */
create function private.notify(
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

create function private.notify_roles(
  target_organisation uuid, roles public.member_role[], event text, event_details jsonb,
  actor uuid default private.current_user_id()
) returns void
language sql security definer set search_path = ''
as $$
  select private.notify(r.user_id, r.organisation_id, event, event_details, actor)
  from public.member_roles r
  where r.organisation_id = target_organisation and r.role = any (roles);
$$;

create function private.notify_payment_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  about jsonb := jsonb_build_object('reference', new.reference, 'payment', new.id);
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    if (select notify_approvers from public.organisation_settings s
        where s.organisation_id = new.organisation_id) then
      perform private.notify_roles(
        new.organisation_id, array['owner', 'admin']::public.member_role[], 'payment.requested', about
      );
    end if;
  elsif tg_op = 'UPDATE' and old.status <> new.status and new.status in ('approved', 'rejected') then
    perform private.notify(new.requested_by, new.organisation_id, 'payment.' || new.status, about);
    if new.status = 'approved' then
      perform private.notify(e.user_id, new.organisation_id, 'payment.unsigned', about)
      from public.payment_executors e
      where e.organisation_id = new.organisation_id and e.user_id is distinct from new.requested_by;
    end if;
  end if;
  return null;
end;
$$;
create trigger payment_requests_notify after insert or update on public.payment_requests
  for each row execute function private.notify_payment_request();

create function private.notify_payment_transfer() returns trigger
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
create trigger payment_transfers_notify after update on public.payment_transfers
  for each row execute function private.notify_payment_transfer();

create function private.notify_payout_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  perform private.notify_roles(w.organisation_id,
    array['owner', 'admin', 'payroll_manager']::public.member_role[], 'people.payout_wallet',
    jsonb_build_object('person', private.worker_label(w), 'worker', w.id,
      'first', case when tg_op = 'INSERT' then 'yes' end))
  from public.workers w join public.organisation_settings s using (organisation_id)
  where w.user_id = new.user_id and w.status in ('active', 'suspended') and s.notify_wallet_changes;
  return null;
end;
$$;
create trigger personal_wallets_notify after insert or update on public.personal_wallets
  for each row execute function private.notify_payout_wallet();

create function private.notify_sign_in_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- The first wallet is how the account came to be.
  if new.status = 'verified' and not new.is_primary and (
    tg_op = 'INSERT' or old.status <> 'verified'
  ) then
    perform private.notify(new.user_id, null, 'security.wallet_added',
      jsonb_build_object('wallet', new.address), null);
  elsif tg_op = 'UPDATE' and old.status = 'verified' and new.status = 'removed' then
    perform private.notify(new.user_id, null, 'security.wallet_removed',
      jsonb_build_object('wallet', new.address), null);
  end if;
  return null;
end;
$$;
create trigger wallets_notify after insert or update on public.wallets
  for each row execute function private.notify_sign_in_wallet();

-- What people have already been paid was on their notifications page; it stays there, as read.
insert into public.notifications (user_id, organisation_id, kind, details, created_at, read_at)
select i.recipient_id, r.organisation_id, 'payment.received',
  jsonb_build_object('reference', r.reference), t.confirmed_at, now()
from public.payment_transfers t join public.payment_items i on i.id = t.item_id
join public.payment_requests r on r.id = i.request_id
where t.status = 'confirmed' and i.recipient_id is not null
order by t.confirmed_at;

-- Keeping records and access in step ---------------------------------------------------------

/* Accepting an invitation puts a person behind the record that was made for them. */
create function private.link_worker() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  worker public.workers;
begin
  if private.workspace_of(new.role) = 'employee' then
    update public.workers set user_id = new.accepted_by, status = 'active',
      classification = new.role
    where id = new.worker_id and status = 'invited' returning * into worker;
    if not found then
      insert into public.workers (organisation_id, user_id, wallet_address, classification, status)
      values (new.organisation_id, new.accepted_by, new.wallet_address, new.role, 'active')
      returning * into worker;
    end if;
  end if;
  perform private.notify(new.invited_by, new.organisation_id, 'people.joined', jsonb_build_object(
    -- They rarely have a name of their own yet. An employer who wrote one down sees that.
    'person', case when worker.id is null
      then private.member_label(new.organisation_id, new.accepted_by) else private.worker_label(worker) end,
    'worker', worker.id
  ));
  return null;
end;
$$;
create trigger invitations_link_worker after update on public.invitations
  for each row when (old.accepted_at is null and new.accepted_at is not null)
  execute function private.link_worker();

create function private.follow_member_role() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.role = old.role then return null; end if;
    update public.workers set classification = new.role
    where organisation_id = new.organisation_id and user_id = new.user_id and status <> 'ended'
      and new.workspace = 'employee';
    perform private.notify(new.user_id, new.organisation_id, 'people.role',
      jsonb_build_object('to', new.role));
  elsif old.workspace = 'employee' then
    -- Their profile is out of the employer's sight from here on, so the name stays with the record.
    update public.workers w set status = 'ended', end_date = coalesce(
        w.end_date, greatest(current_date, w.start_date)
      ), full_name = coalesce(
        w.full_name, (select nullif(p.full_name, '') from public.profiles p where p.id = w.user_id)
      )
    where w.organisation_id = old.organisation_id and w.user_id = old.user_id
      and w.status <> 'ended';
  end if;
  return null;
end;
$$;
create trigger member_roles_follow after update or delete on public.member_roles
  for each row execute function private.follow_member_role();

/* Which details changed, never what they say: a log is read by more people than a record. */
create function private.audit_worker() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  changed text := concat_ws(', ',
    case when old.full_name is distinct from new.full_name and new.status <> 'ended' then 'name' end,
    case when old.contact_email is distinct from new.contact_email then 'email' end,
    case when old.staff_number is distinct from new.staff_number then 'staff number' end,
    case when old.job_title is distinct from new.job_title then 'job title' end,
    case when old.department is distinct from new.department then 'department' end,
    case when old.employment_basis is distinct from new.employment_basis then 'basis' end,
    case when old.start_date is distinct from new.start_date then 'start date' end,
    case when old.pay_frequency is distinct from new.pay_frequency then 'pay cycle' end
  );
begin
  if changed <> '' then
    perform private.record(new.organisation_id, 'worker.updated',
      jsonb_build_object('fields', changed, 'person', private.worker_label(new)), new.user_id);
  end if;
  if old.payroll_eligible <> new.payroll_eligible then
    perform private.record(new.organisation_id,
      case when new.payroll_eligible then 'worker.payroll_on' else 'worker.payroll_off' end,
      jsonb_build_object('person', private.worker_label(new)), new.user_id);
  end if;
  return null;
end;
$$;
create trigger workers_audit after update on public.workers
  for each row execute function private.audit_worker();

-- Row level security -------------------------------------------------------------------------

alter table public.user_settings enable row level security;
alter table public.organisation_settings enable row level security;
alter table public.workers enable row level security;
alter table public.compensation enable row level security;
alter table public.payment_destination_history enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.notifications enable row level security;
alter table public.email_deliveries enable row level security;

revoke all on public.user_settings, public.organisation_settings, public.workers,
  public.compensation, public.payment_destination_history, public.documents,
  public.document_versions, public.notifications, public.email_deliveries
from anon, authenticated;

grant select, insert, update on public.user_settings to authenticated;
grant select on public.organisation_settings, public.workers, public.payment_destination_history,
  public.documents, public.document_versions, public.notifications, public.email_deliveries
to authenticated;
-- Everything but the amount. open_compensation() gives that out and records who asked.
grant select (id, worker_id, unit, effective_from, set_by, created_at)
  on public.compensation to authenticated;
grant update (full_name, contact_email, staff_number, job_title, department, employment_basis,
  start_date, pay_frequency, payroll_eligible) on public.workers to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select (worker_id) on public.invitations to authenticated;

create policy "People read their own settings" on public.user_settings for select to authenticated
  using (user_id = (select private.current_user_id()));
create policy "People add their own settings" on public.user_settings for insert to authenticated
  with check (user_id = (select private.current_user_id()));
create policy "People change their own settings" on public.user_settings for update to authenticated
  using (user_id = (select private.current_user_id()))
  with check (user_id = (select private.current_user_id()));

create policy "The employer side reads the organisation's settings"
  on public.organisation_settings for select to authenticated
  using (private.reads_workforce(organisation_id));

-- The person themselves reads my_employment(), which leaves out what is the employer's business.
create policy "The employer side reads employment records" on public.workers for select to authenticated
  using (private.reads_workforce(organisation_id));
create policy "Those who run the workforce edit employment records"
  on public.workers for update to authenticated
  using (status <> 'ended' and private.may_edit_worker(organisation_id, user_id))
  with check (private.may_edit_worker(organisation_id, user_id));

create policy "Those who read pay see when it was agreed" on public.compensation for select to authenticated
  using (exists (
    select 1 from public.workers w where w.id = worker_id and private.reads_pay(w.organisation_id)
  ));

create policy "People read their own pay wallets, employers those since then"
  on public.payment_destination_history for select to authenticated
  using (purpose = 'payout' and (
    user_id = (select private.current_user_id())
    or private.reads_payout_history(user_id, effective_until)
  ));
create policy "The employer side reads its treasury history"
  on public.payment_destination_history for select to authenticated
  using (purpose = 'treasury' and private.reads_workforce(organisation_id));

create policy "Whoever may read a kind of document, or was given one, reads it"
  on public.documents for select to authenticated using (private.reads_document(documents));
create policy "Whoever reads a document reads its versions"
  on public.document_versions for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id));

create policy "People read their own notifications" on public.notifications for select to authenticated
  using (user_id = (select private.current_user_id()));
create policy "People mark their own notifications" on public.notifications for update to authenticated
  using (user_id = (select private.current_user_id()))
  with check (user_id = (select private.current_user_id()));
create policy "People read what was emailed to them" on public.email_deliveries for select to authenticated
  using (user_id = (select private.current_user_id()));

-- Searching the workforce --------------------------------------------------------------------

/* Columns the API works out per row, so a list can be searched and sorted by them. They run as
   whoever asks, so they show nothing that person could not read row by row. */
create function public.worker_name(worker public.workers) returns text
language sql stable set search_path = ''
as $$
  select coalesce(
    (select nullif(p.full_name, '') from public.profiles p where p.id = worker.user_id),
    worker.full_name,
    left(worker.wallet_address, 6) || '…' || right(worker.wallet_address, 4), 'Someone'
  );
$$;

/* Whether someone can be paid now, or what stands in the way. private.is_payout_wallet() decides;
   this says why. */
create function public.pay_state(worker public.workers) returns text
language sql stable set search_path = ''
as $$
  select case
    when worker.status <> 'active' then worker.status
    when not worker.payroll_eligible then 'excluded'
    when payout.address is null then 'no_wallet'
    when settings.approve_payout_wallets
      and lower(payout.address) is distinct from lower(worker.approved_payout_address) then 'unapproved'
    else 'ready'
  end
  from (select 1) one
  left join public.personal_wallets payout on payout.user_id = worker.user_id
  left join public.organisation_settings settings on settings.organisation_id = worker.organisation_id;
$$;

/* How many people there are of each kind, for the figures above the list. */
create function public.workforce_summary(target_organisation uuid) returns table (
  department text, classification public.member_role, status text, pay_state text, people integer
)
language sql stable set search_path = ''
as $$
  select w.department, w.classification, w.status, public.pay_state(w), count(*)::integer
  from public.workers w where w.organisation_id = target_organisation
  group by 1, 2, 3, 4;
$$;

-- Actions for signed-in people ---------------------------------------------------------------

/* An owner decides who reads pay and whether pay wallets need approval; administrators may choose
   what the organisation is told about. */
create function public.change_organisation_setting(
  target_organisation uuid, setting text, enabled boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_user();
  if enabled is null or setting not in ('admins_read_pay', 'auditors_read_pay',
    'approve_payout_wallets', 'notify_approvers', 'notify_wallet_changes', 'email_invitations')
  or not private.has_role(target_organisation, case
    when setting like 'notify%' or setting like 'email%' then array['owner', 'admin']
    else array['owner'] end::public.member_role[])
  then
    raise exception 'not_allowed';
  end if;
  update public.organisation_settings s set
    admins_read_pay = case setting when 'admins_read_pay' then enabled else s.admins_read_pay end,
    auditors_read_pay = case setting when 'auditors_read_pay' then enabled else s.auditors_read_pay end,
    approve_payout_wallets =
      case setting when 'approve_payout_wallets' then enabled else s.approve_payout_wallets end,
    notify_approvers = case setting when 'notify_approvers' then enabled else s.notify_approvers end,
    notify_wallet_changes =
      case setting when 'notify_wallet_changes' then enabled else s.notify_wallet_changes end,
    email_invitations = case setting when 'email_invitations' then enabled else s.email_invitations end
  where s.organisation_id = target_organisation;
  perform private.record(target_organisation, 'setting.changed',
    jsonb_build_object('setting', setting, 'to', case when enabled then 'on' else 'off' end));
end;
$$;

/* Invites a wallet, replacing its open invitation. Someone to be paid gets an employment record. */
create function private.invite(
  caller uuid, target_organisation uuid, invitee_wallet text, invitee_role public.member_role,
  target_worker uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target_workspace public.workspace := private.workspace_of(invitee_role);
  open_invitation public.invitations;
  new_id uuid;
begin
  if not private.may_grant(caller, target_organisation, invitee_role) then
    raise exception 'not_allowed';
  end if;
  -- Only wallets the organisation already knows. Matching someone's other wallets here would tell
  -- an employer that two addresses belong to one person.
  if exists (
    select 1 from public.member_roles r join public.organisation_members m
      using (organisation_id, user_id)
    where r.organisation_id = target_organisation and r.workspace = target_workspace
      and lower(m.wallet_address) = lower(invitee_wallet)
  ) then
    raise exception 'already_member';
  end if;

  select * into open_invitation from public.invitations i
  where i.organisation_id = target_organisation
    and lower(i.wallet_address) = lower(invitee_wallet)
    and private.workspace_of(i.role) = target_workspace
    and i.accepted_at is null and i.revoked_at is null
  for update;
  if found then
    if not private.may_grant(caller, target_organisation, open_invitation.role) then
      raise exception 'not_allowed';
    end if;
    update public.invitations set revoked_at = now() where id = open_invitation.id;
  end if;

  if target_workspace = 'employee' and target_worker is null then
    update public.workers w set classification = invitee_role
    where w.organisation_id = target_organisation and w.status = 'invited'
      and lower(w.wallet_address) = lower(invitee_wallet) returning id into target_worker;
    if not found then
      insert into public.workers (organisation_id, wallet_address, classification, created_by)
      values (target_organisation, invitee_wallet, invitee_role, caller) returning id into target_worker;
    end if;
  end if;

  insert into public.invitations (organisation_id, wallet_address, role, invited_by, worker_id)
  values (target_organisation, invitee_wallet, invitee_role, caller, target_worker)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.create_invitation(
  target_organisation uuid, invitee_wallet text, invitee_role public.member_role
) returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  return private.invite(private.require_user(), target_organisation, invitee_wallet, invitee_role);
end;
$$;

create function private.set_pay(
  caller uuid, target_worker uuid, sealed text, pay_unit text, starts date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  worker public.workers;
begin
  select * into worker from public.workers where id = target_worker;
  if not found or worker.status = 'ended'
    or not private.may_edit_worker(worker.organisation_id, worker.user_id)
    or not private.reads_pay(worker.organisation_id)
  then
    raise exception 'pay_not_allowed';
  end if;
  insert into public.compensation (worker_id, sealed_amount, unit, effective_from, set_by)
  values (worker.id, sealed, pay_unit, coalesce(starts, current_date), caller);
  perform private.record(worker.organisation_id, 'pay.changed',
    jsonb_build_object('person', private.worker_label(worker)), worker.user_id);
end;
$$;

/* Adds people to pay, all of them or none. Each gets a record, an invitation bound to their wallet
   and, where given, their agreed pay. The app chooses the ids: the pay is encrypted for one record. */
create function public.invite_workers(target_organisation uuid, people jsonb)
returns table (worker_id uuid, invitation_id uuid)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  caller uuid := private.require_user();
  person jsonb;
  new_worker uuid;
  number_of integer := jsonb_array_length(people);
begin
  if not private.runs_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  if number_of not between 1 and 500 then raise exception 'too_many_people'; end if;
  -- One import at a time, so two of them cannot add the same person.
  perform 1 from public.organisations where id = target_organisation for update;

  for person in select * from jsonb_array_elements(people) loop
    new_worker := (person ->> 'id')::uuid;
    if exists (
      select 1 from public.workers w where w.organisation_id = target_organisation
        and w.status <> 'ended' and lower(w.wallet_address) = lower(person ->> 'wallet')
    ) then
      raise exception 'worker_exists';
    end if;
    insert into public.workers (
      id, organisation_id, wallet_address, classification, full_name, contact_email, staff_number,
      job_title, department, employment_basis, start_date, pay_frequency, created_by
    ) values (
      new_worker, target_organisation, person ->> 'wallet',
      (person ->> 'classification')::public.member_role, person ->> 'full_name',
      person ->> 'contact_email', person ->> 'staff_number', person ->> 'job_title',
      person ->> 'department', person ->> 'employment_basis', (person ->> 'start_date')::date,
      person ->> 'pay_frequency', caller
    );
    if person ? 'pay' then
      perform private.set_pay(caller, new_worker, person #>> '{pay,sealed}', person #>> '{pay,unit}',
        (person ->> 'start_date')::date);
    end if;
    worker_id := new_worker;
    invitation_id := private.invite(caller, target_organisation, person ->> 'wallet',
      (person ->> 'classification')::public.member_role, new_worker);
    return next;
  end loop;
  if number_of > 1 then
    perform private.record(target_organisation, 'worker.imported',
      jsonb_build_object('count', number_of::text));
  end if;
end;
$$;

/* Suspends someone's pay, ends their employment or takes either back. Their access to their own
   records stays until it is removed, with remove_member_role. */
create function public.set_worker_status(target_worker uuid, new_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  worker public.workers;
begin
  perform private.require_user();
  select * into worker from public.workers where id = target_worker for update;
  if not found or worker.user_id is null
    or not private.may_edit_worker(worker.organisation_id, worker.user_id)
    or new_status not in ('active', 'suspended', 'ended')
  then
    raise exception 'not_allowed';
  end if;
  if worker.status = new_status then return; end if;
  if worker.status = 'ended' then
    if new_status <> 'active' then raise exception 'not_allowed'; end if;
    if not exists (
      select 1 from public.member_roles r where r.organisation_id = worker.organisation_id
        and r.user_id = worker.user_id and r.workspace = 'employee'
    ) then
      raise exception 'worker_left';
    end if;
  end if;

  update public.workers set status = new_status, end_date = case when new_status = 'ended'
    then greatest(current_date, start_date) end
  where id = worker.id;
  perform private.record(worker.organisation_id, 'worker.' || new_status,
    jsonb_build_object('from', worker.status, 'person', private.worker_label(worker)), worker.user_id);
  perform private.notify(worker.user_id, worker.organisation_id, 'people.status',
    jsonb_build_object('to', new_status));
end;
$$;

/* Deletes the record of someone who never joined. Returns the files the app has to delete. */
create function public.delete_worker(target_worker uuid) returns setof uuid
language plpgsql security definer set search_path = ''
as $$
declare
  worker public.workers;
  files uuid[];
begin
  perform private.require_user();
  select * into worker from public.workers where id = target_worker for update;
  if not found or worker.user_id is not null or worker.status <> 'invited'
    or not private.runs_workforce(worker.organisation_id)
  then
    raise exception 'not_allowed';
  end if;
  files := array(select v.id from public.document_versions v
    join public.documents d on d.id = v.document_id where d.worker_id = worker.id);
  update public.invitations set revoked_at = now()
  where worker_id = worker.id and accepted_at is null and revoked_at is null;
  delete from public.workers where id = worker.id;
  perform private.record(worker.organisation_id, 'worker.deleted',
    jsonb_build_object('person', private.worker_label(worker)));
  return query select unnest(files);
end;
$$;

/* Approves the wallet someone chose for their pay. Not by whoever prepares payments. */
create function public.approve_payout_wallet(target_worker uuid, wallet_address text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  worker public.workers;
begin
  select * into worker from public.workers where id = target_worker for update;
  if not found or not private.has_role(
    worker.organisation_id, array['owner', 'admin']::public.member_role[]
  ) or not private.may_edit_worker(worker.organisation_id, worker.user_id) then
    raise exception 'not_allowed';
  end if;
  -- What the approver saw has to be what is there now.
  if not private.owns_wallet(worker.user_id, $2) or not exists (
    select 1 from public.personal_wallets p
    where p.user_id = worker.user_id and lower(p.address) = lower($2)
  ) then
    raise exception 'payout_changed';
  end if;
  update public.workers set approved_payout_address = $2, approved_payout_by = caller,
    approved_payout_at = now()
  where id = worker.id;
  perform private.record(worker.organisation_id, 'payout_wallet.approved',
    jsonb_build_object('person', private.worker_label(worker)), worker.user_id);
  perform private.notify(worker.user_id, worker.organisation_id, 'people.payout_approved');
end;
$$;

create function public.set_compensation(
  target_worker uuid, sealed text, pay_unit text, starts date
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.set_pay(private.require_user(), target_worker, sealed, pay_unit, starts);
end;
$$;

/* Hands the encrypted amounts to someone who may read pay, and notes that they asked. */
create function public.open_compensation(target_worker uuid)
returns table (sealed_amount text, unit text, effective_from date, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  caller uuid := private.require_user();
  worker public.workers;
begin
  select * into worker from public.workers w where w.id = target_worker;
  if not found or not private.reads_pay(worker.organisation_id) then
    raise exception 'not_allowed';
  end if;
  -- Once an hour is enough to know who looked.
  if not exists (
    select 1 from public.audit_log a where a.organisation_id = worker.organisation_id
      and a.action = 'pay.opened' and a.actor_id = caller
      and a.details ->> 'worker' = worker.id::text and a.created_at > now() - interval '1 hour'
  ) then
    perform private.record(worker.organisation_id, 'pay.opened', jsonb_build_object(
      'person', private.worker_label(worker), 'worker', worker.id), worker.user_id);
  end if;
  return query select c.sealed_amount, c.unit, c.effective_from, c.created_at
  from public.compensation c where c.worker_id = worker.id
  order by c.effective_from desc, c.created_at desc;
end;
$$;

/* Whether someone may open a document, noting it when the employer side does. */
create function public.open_document(target_version uuid)
returns table (file_name text, media_type text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  caller uuid := private.require_user();
  document public.documents;
begin
  select d.* into document from public.documents d
  join public.document_versions v on v.document_id = d.id where v.id = target_version;
  if not found or not private.reads_document(document) then raise exception 'not_allowed'; end if;
  if private.staff_reads_document(document) then
    perform private.record(document.organisation_id, 'document.opened',
      jsonb_build_object('title', document.title),
      (select w.user_id from public.workers w where w.id = document.worker_id));
  end if;
  return query select v.file_name, v.media_type from public.document_versions v
  where v.id = target_version;
end;
$$;

create function public.share_document(target_document uuid, visible boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  document public.documents;
  person uuid;
begin
  perform private.require_user();
  select * into document from public.documents where id = target_document for update;
  if not found or document.worker_id is null or not private.manages_document(document) then
    raise exception 'not_allowed';
  end if;
  if document.shared = visible then return; end if;
  update public.documents set shared = visible where id = document.id;
  select user_id into person from public.workers where id = document.worker_id;
  perform private.record(document.organisation_id,
    case when visible then 'document.shared' else 'document.unshared' end,
    jsonb_build_object('title', document.title), person);
  if visible then
    perform private.notify(person, document.organisation_id, 'document.shared',
      jsonb_build_object('title', document.title));
  end if;
end;
$$;

/* Deletes a document and all its versions. Returns the files the app has to delete. People may take
   back what they added themselves. */
create function public.delete_document(target_document uuid) returns setof uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  document public.documents;
  files uuid[];
begin
  select * into document from public.documents where id = target_document for update;
  if not found or not (private.manages_document(document) or (
    document.created_by = caller and private.reads_document(document)
  )) then
    raise exception 'not_allowed';
  end if;
  files := array(select id from public.document_versions where document_id = document.id);
  delete from public.documents where id = document.id;
  perform private.record(document.organisation_id, 'document.deleted',
    jsonb_build_object('title', document.title),
    (select w.user_id from public.workers w where w.id = document.worker_id));
  return query select unnest(files);
end;
$$;

/* Someone's own employment. It leaves out pay, which they open with their wallet once it arrives. */
create function public.my_employment() returns table (
  id uuid, organisation_id uuid, classification public.member_role, status text, job_title text,
  department text, staff_number text, employment_basis text, start_date date, end_date date,
  pay_frequency text, payout_approved boolean
)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.organisation_id, w.classification, w.status, w.job_title, w.department,
    w.staff_number, w.employment_basis, w.start_date, w.end_date,
    coalesce(w.pay_frequency, p.pay_frequency),
    not s.approve_payout_wallets or exists (
      select 1 from public.personal_wallets a
      where a.user_id = w.user_id and lower(a.address) = lower(w.approved_payout_address)
    )
  from public.workers w
  join public.organisation_settings s on s.organisation_id = w.organisation_id
  left join public.payroll_settings p on p.organisation_id = w.organisation_id
  where w.user_id = (select private.current_user_id())
  order by w.status = 'ended', w.created_at desc;
$$;

/* The payer's address is on the public transaction. It is left out all the same: listing an
   employer's treasury for its staff is not what this is for. */
drop function public.my_payments();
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

create function public.end_wallet_session(target_session uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.wallet_sessions set revoked_at = now()
  where session_id = target_session and user_id = private.current_user_id() and revoked_at is null;
$$;

-- Actions for the server ---------------------------------------------------------------------

/* Ties a new Supabase session to the wallet that signed for it, for as long as its owner chose. */
create or replace function public.start_wallet_session(
  new_session uuid, target_user uuid, wallet_address text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.wallet_sessions where expires_at < now() - interval '30 days';
  insert into public.wallet_sessions (session_id, user_id, wallet_id, expires_at)
  select new_session, w.user_id, w.id, now() + make_interval(hours => coalesce(
    (select s.session_hours from public.user_settings s where s.user_id = target_user), 24
  ))
  from public.wallets w
  where w.user_id = target_user and lower(w.address) = lower(wallet_address)
    and w.status = 'verified';
  if not found then raise exception 'not_allowed'; end if;
end;
$$;

/* Whether someone may put a file here. The server asks before it stores one. */
create function private.may_add_document(
  target_user uuid, target_organisation uuid, target_worker uuid, document_kind text
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select (target_worker is null or exists (
    select 1 from public.workers w
    where w.id = target_worker and w.organisation_id = target_organisation
  )) and (
    exists (
      select 1 from public.member_roles r
      join public.organisation_settings s using (organisation_id)
      where r.organisation_id = target_organisation and r.user_id = target_user and (
        r.role in ('owner', 'payroll_manager')
        or r.role = 'admin' and (s.admins_read_pay or document_kind not in ('payslip', 'statement'))
      )
    )
    -- People add their own papers, and nothing that would pass for their employer's.
    or document_kind in ('identity', 'tax', 'other') and exists (
      select 1 from public.workers w join public.member_roles r
        on r.organisation_id = w.organisation_id and r.user_id = w.user_id and r.workspace = 'employee'
      where w.id = target_worker and w.user_id = target_user
    )
  );
$$;

/* Records a file the server has checked, encrypted and stored. With a document that exists, it is
   the next version of it. */
create function public.record_document(
  target_user uuid, target_organisation uuid, target_worker uuid, target_document uuid,
  document_kind text, document_title text, visible boolean,
  new_version uuid, name_of_file text, type_of_file text, size_of_file integer
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  document public.documents;
  person uuid;
  by_person boolean;
  number_of integer;
begin
  select * into document from public.documents where id = target_document for update;
  if found and (document.organisation_id <> target_organisation
    or document.worker_id is distinct from target_worker or document.kind <> document_kind)
    or not private.may_add_document(target_user, target_organisation, target_worker, document_kind)
  then
    raise exception 'not_allowed';
  end if;
  select w.user_id into person from public.workers w where w.id = target_worker;
  by_person := person is not distinct from target_user;
  if document.id is null then
    insert into public.documents
      (id, organisation_id, worker_id, kind, title, shared, created_by)
    values (target_document, target_organisation, target_worker, document_kind,
      btrim(document_title), target_worker is not null and (visible or by_person), target_user)
    returning * into document;
  elsif by_person and document.created_by is distinct from target_user then
    -- What the employer filed, the person can read but not replace.
    raise exception 'not_allowed';
  end if;

  select coalesce(max(version), 0) + 1 into number_of
  from public.document_versions where document_id = document.id;
  insert into public.document_versions
    (id, document_id, version, file_name, media_type, size_bytes, uploaded_by)
  values (new_version, document.id, number_of, name_of_file, type_of_file, size_of_file, target_user);
  perform private.record(document.organisation_id,
    case number_of when 1 then 'document.added' else 'document.replaced' end,
    jsonb_build_object('title', document.title), person, target_user);
  if by_person then
    perform private.notify_roles(document.organisation_id,
      array['owner', 'admin', 'payroll_manager']::public.member_role[], 'document.received',
      jsonb_build_object('title', document.title, 'worker', target_worker,
        'person', private.member_label(document.organisation_id, target_user)), target_user);
  elsif document.shared then
    perform private.notify(person, document.organisation_id, 'document.shared',
      jsonb_build_object('title', document.title), target_user);
  end if;
end;
$$;

create function public.may_add_document(
  target_user uuid, target_organisation uuid, target_worker uuid, document_kind text
) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.may_add_document($1, $2, $3, $4); $$;

-- Function grants ----------------------------------------------------------------------------

revoke all on all functions in schema private from public;
grant execute on function
  private.reads_workforce(uuid),
  private.reads_pay(uuid),
  private.may_edit_worker(uuid, uuid),
  private.reads_payout_history(uuid, timestamptz),
  private.reads_document(public.documents)
to authenticated;

revoke all on function
  public.worker_name(public.workers),
  public.pay_state(public.workers),
  public.workforce_summary(uuid),
  public.change_organisation_setting(uuid, text, boolean),
  public.invite_workers(uuid, jsonb),
  public.set_worker_status(uuid, text),
  public.delete_worker(uuid),
  public.approve_payout_wallet(uuid, text),
  public.set_compensation(uuid, text, text, date),
  public.open_compensation(uuid),
  public.open_document(uuid),
  public.share_document(uuid, boolean),
  public.delete_document(uuid),
  public.my_employment(),
  public.my_payments(),
  public.end_wallet_session(uuid),
  public.may_add_document(uuid, uuid, uuid, text),
  public.record_document(uuid, uuid, uuid, uuid, text, text, boolean, uuid, text, text, integer)
from public, anon, authenticated;
grant execute on function
  public.worker_name(public.workers),
  public.pay_state(public.workers),
  public.workforce_summary(uuid),
  public.change_organisation_setting(uuid, text, boolean),
  public.invite_workers(uuid, jsonb),
  public.set_worker_status(uuid, text),
  public.delete_worker(uuid),
  public.approve_payout_wallet(uuid, text),
  public.set_compensation(uuid, text, text, date),
  public.open_compensation(uuid),
  public.open_document(uuid),
  public.share_document(uuid, boolean),
  public.delete_document(uuid),
  public.my_employment(),
  public.my_payments(),
  public.end_wallet_session(uuid)
to authenticated;
grant execute on function
  public.may_add_document(uuid, uuid, uuid, text),
  public.record_document(uuid, uuid, uuid, uuid, text, text, boolean, uuid, text, text, integer)
to service_role;
-- The server notes what it emailed.
grant insert on public.email_deliveries to service_role;
