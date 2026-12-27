/*
 * Email, sent through a Gmail account that an organisation connects. All of it is optional: the bell
 * in CONFPAY stays the record of what people were told, and nothing waits for an email.
 *
 * - The keys to a mailbox are encrypted by the server before they get here and sit in the private
 *   schema, which the API does not serve. No signed-in person can read them, whatever their role.
 * - One message has one recipient. What it will say is worked out when it is sent, from what is true
 *   then: a payment that turned out differently, or someone who left, means no email.
 * - An idempotency key makes each message unique, however often the reason for it comes up.
 * - Nothing here holds an amount. The queue has the same details as the bell.
 *
 * Undo with supabase/rollback/20270104000000_mail.sql.
 */
begin;

-- What people and organisations want -------------------------------------------------------------

/* Finer than before: a reminder is not a payment, and a payslip is not just any document. What
   someone had switched off stays off. */
alter table public.user_settings
  add column app_reminders boolean not null default true,
  add column app_approvals boolean not null default true,
  add column app_payslips boolean not null default true,
  -- Emails come only after someone confirmed an address of their own, which switches this on.
  add column email_enabled boolean not null default false,
  add column email_reminders boolean not null default true,
  add column email_approvals boolean not null default true,
  add column email_payslips boolean not null default true,
  add column email_announcements boolean not null default true,
  -- Whoever reads the organisation's mailbox would see that something changed in a private account.
  add column email_security boolean not null default false,
  alter column email_payments set default true,
  alter column email_people set default true,
  alter column email_documents set default true;
update public.user_settings set app_reminders = app_payments, app_approvals = app_payments,
  app_payslips = app_documents, email_payments = true, email_people = true, email_documents = true;

alter table public.organisation_settings
  alter column email_invitations set default true,
  add column email_reminders boolean not null default true,
  add column email_approvals boolean not null default true,
  add column email_payments boolean not null default true,
  add column email_payslips boolean not null default true,
  add column email_documents boolean not null default true,
  add column email_people boolean not null default true,
  add column email_announcements boolean not null default true,
  -- Who may send people something by email: announcements, invitations and reminders.
  add column email_senders text not null default 'managers'
    check (email_senders in ('managers', 'payroll')),
  add column reminder_days integer not null default 3 check (reminder_days between 1 and 7),
  -- A few words of the organisation's own in every invitation.
  add column invitation_note text
    check (invitation_note = btrim(invitation_note) and char_length(invitation_note) between 1 and 600);
update public.organisation_settings set email_invitations = true;

alter table public.announcements
  add column audience text not null default 'everyone'
    check (audience in ('everyone', 'employee', 'contractor')),
  add column by_email boolean not null default false;
grant select (audience, by_email) on public.announcements to authenticated;
drop policy "Everyone in an organisation reads its announcements" on public.announcements;
create policy "People read the announcements that are meant for them" on public.announcements
  for select to authenticated using (exists (
    select 1 from public.member_roles r where r.organisation_id = announcements.organisation_id
      and r.user_id = (select private.current_user_id())
      and (r.workspace = 'employer' or audience = 'everyone' or r.role::text = audience)
  ));

-- The mailbox -------------------------------------------------------------------------------------

create table private.mail_connections (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  address text not null check (char_length(address) <= 254),
  google_subject text not null,
  -- Ciphertext. The refresh token is gone once the connection is broken.
  sealed_refresh text check (length(sealed_refresh) between 20 and 8000),
  sealed_access text check (length(sealed_access) between 20 and 12000),
  access_until timestamptz,
  state text not null default 'connected' check (state in ('connected', 'broken')),
  broken_because text check (broken_because in ('revoked', 'permission', 'blocked')),
  connected_by uuid references public.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  -- Set when Google says that this mailbox has sent enough for now.
  paused_until timestamptz,
  check ((state = 'connected') = (sealed_refresh is not null)),
  check ((state = 'broken') = (broken_because is not null))
);
create index mail_connections_subject_idx on private.mail_connections (google_subject);

/* Someone on their way to Google and back. It works once, for the person, the sign-in and the
   organisation it was made for. */
create table private.mail_attempts (
  state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  sealed text not null check (length(sealed) between 20 and 2000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index mail_attempts_user_idx on private.mail_attempts (user_id);

/* An address someone says is theirs, until they open the link that was sent to it. */
create table private.address_checks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  address text not null check (char_length(address) <= 254),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null default now() + interval '1 hour'
);

-- Messages ----------------------------------------------------------------------------------------

/* The queue, and afterwards the record. Never the text, only what it was about. */
create table public.mail_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  -- One person, or one address where there is no account yet.
  user_id uuid references public.profiles (id) on delete cascade,
  address text check (char_length(address) <= 254),
  -- The same for people to read: a name, or an address with most of it hidden.
  recipient text not null,
  kind text not null,
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and length(details::text) <= 4000),
  -- The invitation, announcement or run it belongs to.
  subject_id uuid,
  idempotency_key text not null unique check (char_length(idempotency_key) <= 200),
  status text not null default 'waiting' check (status in (
    'waiting',    -- to be sent, for the first time or again
    'sending',    -- handed to Google, no answer yet
    'sent',       -- Google took it
    'failed',     -- given up
    'cancelled',  -- no longer true or no longer wanted, so never sent
    'unclear'     -- no answer came. It may have been sent, so it is not sent again
  )),
  attempts integer not null default 0,
  error_code text check (char_length(error_code) <= 60),
  next_try_at timestamptz not null default now(),
  claimed_until timestamptz,
  started_at timestamptz,
  google_id text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (user_id is not null or address is not null or status not in ('waiting', 'sending'))
);
create index mail_messages_organisation_idx on public.mail_messages (organisation_id, created_at desc);
create index mail_messages_open_idx on public.mail_messages (next_try_at)
  where status in ('waiting', 'sending');
create index mail_messages_subject_idx on public.mail_messages (subject_id);
create index mail_messages_user_idx on public.mail_messages (user_id, created_at desc);

/* One row: the ticket the database gives the site when it asks it to send what is waiting. */
create table private.mailer (
  only_row boolean primary key default true check (only_row),
  ticket text,
  ticket_until timestamptz,
  asked_at timestamptz,
  answered_at timestamptz
);
insert into private.mailer default values;

-- It never held anything.
drop table public.email_deliveries;

-- Who may do what ---------------------------------------------------------------------------------

create function private.manages_mail(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(target_organisation, array['owner', 'admin']::public.member_role[]);
$$;

/* Whether the caller may have the organisation's mailbox write to people. */
create function private.sends_mail(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.manages_mail(target_organisation) or (
    private.runs_workforce(target_organisation) and exists (
      select 1 from public.organisation_settings s
      where s.organisation_id = target_organisation and s.email_senders = 'payroll'
    )
  );
$$;

create function private.mailbox_works(target_organisation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.mail_connections c
    where c.organisation_id = target_organisation and c.state = 'connected'
  );
$$;

/* What someone switches on or off. Null for what is not sent to anyone by email. */
create function private.notice_category(event text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when event in ('payday.soon', 'payroll.due', 'payroll.prepared') then 'reminders'
    when event in ('payment.requested', 'payment.approved', 'payment.rejected', 'payment.unsigned')
      then 'approvals'
    when split_part(event, '.', 1) in ('payment', 'payroll', 'payday') then 'payments'
    when event = 'payslip.ready' then 'payslips'
    when split_part(event, '.', 1) = 'document' then 'documents'
    when split_part(event, '.', 1) = 'people' then 'people'
    when split_part(event, '.', 1) = 'announcement' then 'announcements'
    else 'security'
  end;
$$;

/* Notices about someone's own account belong to no organisation, so one of theirs has to send them:
   the first they joined whose mailbox works. */
create function private.mailbox_for(target_user uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.organisation_id
  from public.organisation_members m
  join private.mail_connections c on c.organisation_id = m.organisation_id and c.state = 'connected'
  where m.user_id = target_user and exists (
    select 1 from public.member_roles r
    where r.organisation_id = m.organisation_id and r.user_id = m.user_id
  )
  order by m.created_at, m.organisation_id limit 1;
$$;

/* Whether a notice would go out by email now: a confirmed address, a working mailbox, and nobody
   who switched it off. */
create function private.reached_by_email(
  target_user uuid, target_organisation uuid, category text
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.mailbox_works(target_organisation) and exists (
    select 1 from public.profiles p
    join public.user_settings s on s.user_id = p.id
    join public.organisation_settings o on o.organisation_id = target_organisation
    where p.id = target_user and p.email is not null and s.email_enabled
      and (to_jsonb(s) ->> ('email_' || category))::boolean
      and (category = 'security' or (to_jsonb(o) ->> ('email_' || category))::boolean)
  ) and exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation and r.user_id = target_user
  );
$$;

-- Queueing ----------------------------------------------------------------------------------------

/* Puts a notice in the queue as well. Whatever goes wrong here, what it is about goes ahead: a
   payment is never held up by an email. */
create function private.queue_notice(
  target_user uuid, target_organisation uuid, event text, event_details jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  category text := private.notice_category(event);
  sender uuid := coalesce(target_organisation, private.mailbox_for(target_user));
  about uuid;
begin
  if sender is null or event = 'people.invitation_unsent'
    or not private.reached_by_email(target_user, sender, category) then
    return;
  end if;
  if category = 'announcements' then
    about := (event_details ->> 'announcement')::uuid;
    if not exists (select 1 from public.announcements a where a.id = about and a.by_email) then
      return;
    end if;
  end if;
  -- Nobody needs more than this in a day. The bell has the rest.
  if (select count(*) from public.mail_messages m
      where m.user_id = target_user and m.created_at > now() - interval '1 day') >= 40 then
    return;
  end if;
  insert into public.mail_messages (
    organisation_id, user_id, recipient, kind, details, subject_id, idempotency_key, next_try_at
  ) values (
    sender, target_user, private.member_label(sender, target_user), event, event_details, about,
    /* Reminders and announcements reach someone once. Anything else can rightly happen again, but
       not twice within ten minutes. */
    'notice/' || event || '/' || target_user || '/' || coalesce(
      event_details ->> 'item', about::text,
      case when category = 'reminders' then event_details ->> 'id' end,
      md5(event_details::text || sender) || '/' || floor(extract(epoch from now()) / 600)
    ),
    -- Most payments arrive within a minute. "On its way" is only worth an email if this one does not.
    now() + case when event = 'payment.sending' then interval '5 minutes' else interval '0' end
  ) on conflict (idempotency_key) do nothing;
exception when others then
  raise warning 'a notice was not queued for email: %', sqlstate;
end;
$$;

/* As before, by the finer categories, and by email as well for those who want that. */
create or replace function private.notify(
  target_user uuid, target_organisation uuid, event text, event_details jsonb default '{}',
  actor uuid default private.current_user_id()
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  category text := private.notice_category(event);
  settings jsonb;
begin
  if target_user is null or target_user is not distinct from actor then return; end if;
  select to_jsonb(s) into settings from public.user_settings s where s.user_id = target_user;
  -- Anything about the security of an account always appears under the bell.
  if category = 'security' or coalesce((settings ->> ('app_' || category))::boolean, true) then
    insert into public.notifications (user_id, organisation_id, kind, details)
    values (target_user, target_organisation, event, jsonb_strip_nulls(event_details));
  end if;
  perform private.queue_notice(target_user, target_organisation, event,
    jsonb_strip_nulls(event_details));
end;
$$;

-- Announcements -----------------------------------------------------------------------------------

drop function public.post_announcement(uuid, text, text);
create function public.post_announcement(
  target_organisation uuid, heading text, message text, meant_for text default 'everyone',
  also_by_email boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  new_id uuid;
begin
  if not private.runs_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  if also_by_email then
    if not private.sends_mail(target_organisation) then raise exception 'mail_not_allowed'; end if;
    if not private.mailbox_works(target_organisation) then raise exception 'no_mailbox'; end if;
  end if;
  -- One at a time, so that the limit holds however fast someone clicks.
  perform 1 from public.organisations where id = target_organisation for update;
  if (select count(*) from public.announcements a where a.organisation_id = target_organisation
      and a.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_announcements';
  end if;
  insert into public.announcements (organisation_id, title, body, posted_by, audience, by_email)
  values (target_organisation, btrim(heading), btrim(message), caller, meant_for, also_by_email)
  returning id into new_id;
  perform private.record(target_organisation, 'announcement.posted', jsonb_build_object(
    'title', btrim(heading), 'audience', meant_for, 'email', case when also_by_email then 'yes' end));
  perform private.notify(r.user_id, target_organisation, 'announcement.posted',
    jsonb_build_object('title', btrim(heading), 'announcement', new_id, 'audience', meant_for))
  from public.member_roles r
  where r.organisation_id = target_organisation and r.workspace = 'employee'
    and (meant_for = 'everyone' or r.role::text = meant_for);
  return new_id;
end;
$$;

/* How many people an announcement would reach, for whoever is about to post it. */
create function public.announcement_reach(target_organisation uuid)
returns table (audience text, people integer, by_email integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.runs_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  return query
  select a.name, count(r.user_id)::integer, count(r.user_id) filter (
    where private.reached_by_email(r.user_id, target_organisation, 'announcements'))::integer
  from (values ('everyone'), ('employee'), ('contractor')) a (name)
  left join public.member_roles r on r.organisation_id = target_organisation
    and r.workspace = 'employee' and (a.name = 'everyone' or r.role::text = a.name)
  group by a.name;
end;
$$;

-- Paydays -----------------------------------------------------------------------------------------

/* As before, but as many days ahead as the organisation wants. */
create or replace function private.announce_paydays(at timestamptz default now()) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  near uuid;
  told integer := 0;
begin
  for near in
    update public.payroll_runs r set announced_at = at
    from public.organisation_settings s
    where s.organisation_id = r.organisation_id and r.announced_at is null
      and r.pay_date - private.local_day(r.organisation_id, at) between 0 and s.reminder_days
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

/* The paydays that are coming up, and whether people were reminded. */
create function public.upcoming_reminders(target_organisation uuid)
returns table (
  run_id uuid, run_name text, pay_date date, reminded_at timestamptz, goes_out date,
  people integer, by_email integer
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.runs_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  return query
  select r.id, r.name, r.pay_date, r.announced_at, r.pay_date - s.reminder_days,
    count(w.id)::integer, count(w.id) filter (
      where private.reached_by_email(w.user_id, r.organisation_id, 'reminders'))::integer
  from public.payroll_runs r
  join public.organisation_settings s on s.organisation_id = r.organisation_id
  left join public.payroll_run_items i on i.run_id = r.id and i.excluded_reason is null
  left join public.workers w on w.id = i.worker_id and w.status = 'active'
  where r.organisation_id = target_organisation
    and r.pay_date >= private.local_day(r.organisation_id, now())
    and r.status in ('review_required', 'approved', 'execution_queued')
  group by r.id, s.reminder_days order by r.pay_date, r.created_at limit 100;
end;
$$;

/* Reminds people of a payday now instead of when it is due. Once: the automatic one then stays away. */
create function public.remind_of_payday(target_run uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  run public.payroll_runs;
begin
  perform private.require_user();
  select * into run from public.payroll_runs where id = target_run for update;
  if not found or not private.runs_workforce(run.organisation_id)
    or not private.sends_mail(run.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if run.announced_at is not null then raise exception 'already_reminded'; end if;
  if run.status not in ('review_required', 'approved', 'execution_queued')
    or run.pay_date < private.local_day(run.organisation_id, now()) then
    raise exception 'run_not_upcoming';
  end if;
  update public.payroll_runs set announced_at = now() where id = run.id;
  perform private.tell_payees(run.id, 'payday.soon');
  perform private.record(run.organisation_id, 'mail.reminded', jsonb_build_object('run', run.name));
end;
$$;

-- Invitations -------------------------------------------------------------------------------------

create function private.hidden_address(address text) returns text
language sql immutable set search_path = ''
as $$ select left(address, 1) || '•••@' || split_part(address, '@', 2); $$;

/* Emails the link of an open invitation. It stays an invitation for one wallet: whoever reads the
   email can do nothing with it without that wallet. */
create function public.email_invitation(target_invitation uuid, to_address text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  invitation public.invitations;
  destination text;
  earlier integer;
  new_id uuid;
begin
  select * into invitation from public.invitations where id = target_invitation for update;
  if not found or not private.sends_mail(invitation.organisation_id)
    or not private.may_grant(caller, invitation.organisation_id, invitation.role) then
    raise exception 'not_allowed';
  end if;
  if invitation.accepted_at is not null or invitation.revoked_at is not null
    or invitation.expires_at <= now() then
    raise exception 'invitation_closed';
  end if;
  if not private.mailbox_works(invitation.organisation_id) then raise exception 'no_mailbox'; end if;
  if not (select s.email_invitations from public.organisation_settings s
          where s.organisation_id = invitation.organisation_id) then
    raise exception 'switched_off';
  end if;
  destination := lower(btrim(coalesce(nullif(btrim(to_address), ''), (
    select w.contact_email from public.workers w where w.id = invitation.worker_id
  ))));
  if destination is null then raise exception 'no_address'; end if;
  if destination !~ '^[^@\s<>",;:\\()\[\]]+@[^@\s<>",;:\\()\[\]]+\.[^@\s<>",;:\\()\[\]]+$' then
    raise exception 'bad_address';
  end if;

  select count(*) into earlier from public.mail_messages m
  where m.subject_id = invitation.id and m.kind = 'invitation';
  if earlier >= 3 then raise exception 'too_many_emails'; end if;
  if exists (
    select 1 from public.mail_messages m where m.subject_id = invitation.id and m.kind = 'invitation'
      and (m.status in ('waiting', 'sending') or m.created_at > now() - interval '5 minutes'
        and m.status <> 'failed')
  ) then
    raise exception 'just_emailed';
  end if;
  if (select count(*) from public.mail_messages m
      where m.organisation_id = invitation.organisation_id and m.kind = 'invitation'
        and m.created_at > now() - interval '1 day') >= 200 then
    raise exception 'too_many_emails';
  end if;

  insert into public.mail_messages (
    organisation_id, address, recipient, kind, subject_id, idempotency_key, created_by
  ) values (
    invitation.organisation_id, destination, private.hidden_address(destination), 'invitation',
    invitation.id, 'invitation/' || invitation.id || '/' || earlier + 1, caller
  ) returning id into new_id;
  perform private.record(invitation.organisation_id, 'mail.invitation',
    jsonb_build_object('wallet', invitation.wallet_address,
      'to', private.hidden_address(destination)));
  return new_id;
end;
$$;

/* How the emails about invitations or announcements are getting on, for the people who run them. */
create function public.mail_progress(target_organisation uuid, event text)
returns table (subject_id uuid, sent integer, waiting integer, failed integer, last_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.runs_workforce(target_organisation)
    or event not in ('invitation', 'announcement.posted') then
    raise exception 'not_allowed';
  end if;
  return query
  select m.subject_id, count(*) filter (where m.status = 'sent')::integer,
    count(*) filter (where m.status in ('waiting', 'sending'))::integer,
    count(*) filter (where m.status in ('failed', 'unclear'))::integer, max(m.created_at)
  from public.mail_messages m
  where m.organisation_id = target_organisation and m.kind = event and m.subject_id is not null
  group by m.subject_id;
end;
$$;

-- Connecting a mailbox ----------------------------------------------------------------------------

create function public.begin_mail_connection(
  target_organisation uuid, given_state_hash text, sealed_secrets text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if not private.manages_mail(target_organisation) then raise exception 'not_allowed'; end if;
  delete from private.mail_attempts where expires_at <= now() - interval '1 hour';
  if (select count(*) from private.mail_attempts a where a.user_id = caller) >= 20 then
    raise exception 'too_many_attempts';
  end if;
  insert into private.mail_attempts (state_hash, user_id, session_id, organisation_id, sealed)
  values (given_state_hash, caller, (auth.jwt() ->> 'session_id')::uuid, target_organisation,
    sealed_secrets);
end;
$$;

/* Uses it up, whoever asks. It gives nothing to anyone but the person who started it, in the same
   sign-in, if they may still do this. */
create function public.take_mail_attempt(given_state_hash text)
returns table (organisation_id uuid, sealed text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  attempt private.mail_attempts;
begin
  delete from private.mail_attempts a where a.state_hash = given_state_hash returning * into attempt;
  if attempt.state_hash is null or attempt.expires_at <= now()
    or attempt.user_id is distinct from private.current_user_id()
    or attempt.session_id is distinct from (auth.jwt() ->> 'session_id')::uuid
    or not private.manages_mail(attempt.organisation_id) then
    return;
  end if;
  organisation_id := attempt.organisation_id;
  sealed := attempt.sealed;
  return next;
end;
$$;

/* Whether another organisation uses the same Google account. Ending the access at Google would end
   it for both. */
create function private.shares_account(connection private.mail_connections) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.mail_connections c
    where c.google_subject = connection.google_subject and c.state = 'connected'
      and c.organisation_id <> connection.organisation_id
  );
$$;

/* Stores what Google gave for an organisation. Returns the key of the account it had before, if
   nothing uses that any more, so that the server can hand it back. */
create function public.save_mail_connection(
  target_user uuid, target_organisation uuid, account_address text, account_subject text,
  refresh_token text, access_token text, access_expires timestamptz, site text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  earlier private.mail_connections;
begin
  if not exists (
    select 1 from public.member_roles r where r.organisation_id = target_organisation
      and r.user_id = target_user and r.role in ('owner', 'admin')
  ) then
    raise exception 'not_allowed';
  end if;
  select * into earlier from private.mail_connections c
  where c.organisation_id = target_organisation for update;
  insert into private.mail_connections (
    organisation_id, address, google_subject, sealed_refresh, sealed_access, access_until, connected_by
  ) values (
    target_organisation, account_address, account_subject, refresh_token, access_token,
    access_expires, target_user
  ) on conflict (organisation_id) do update set address = excluded.address,
    google_subject = excluded.google_subject, sealed_refresh = excluded.sealed_refresh,
    sealed_access = excluded.sealed_access, access_until = excluded.access_until,
    connected_by = excluded.connected_by, connected_at = now(), checked_at = now(),
    state = 'connected', broken_because = null, paused_until = null;
  if site like 'https://%' then
    update private.reconciler set site_url = rtrim(site, '/')
    where site_url is distinct from rtrim(site, '/');
  end if;
  perform private.record(target_organisation, 'mail.connected',
    jsonb_build_object('address', account_address), null, target_user);
  perform private.notify_roles(target_organisation, array['owner', 'admin']::public.member_role[],
    'security.mail_connected', jsonb_build_object('address', account_address), target_user);
  -- What was taken up when the mailbox stopped working goes out now, too.
  update public.mail_messages set claimed_until = null
  where organisation_id = target_organisation and status = 'waiting';
  if earlier.sealed_refresh is not null and earlier.google_subject <> account_subject
    and not private.shares_account(earlier) then
    return earlier.sealed_refresh;
  end if;
  return null;
end;
$$;

/* Forgets the mailbox. What was waiting to be sent from it is not sent. Returns the key to hand back
   to Google, unless another organisation uses the same account. */
create function public.end_mail_connection(target_user uuid, target_organisation uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  gone private.mail_connections;
begin
  if not exists (
    select 1 from public.member_roles r where r.organisation_id = target_organisation
      and r.user_id = target_user and r.role in ('owner', 'admin')
  ) then
    raise exception 'not_allowed';
  end if;
  delete from private.mail_connections c where c.organisation_id = target_organisation
  returning * into gone;
  if gone.organisation_id is null then return null; end if;
  update public.mail_messages set status = 'cancelled', error_code = 'disconnected',
    ended_at = now(), address = null, claimed_until = null
  where organisation_id = target_organisation and status = 'waiting';
  perform private.record(target_organisation, 'mail.disconnected',
    jsonb_build_object('address', gone.address), null, target_user);
  perform private.notify_roles(target_organisation, array['owner', 'admin']::public.member_role[],
    'security.mail_disconnected', jsonb_build_object('address', gone.address), target_user);
  return case when gone.sealed_refresh is not null and not private.shares_account(gone)
    then gone.sealed_refresh end;
end;
$$;

/* For the server alone, right before it sends. */
create function public.open_mail_connection(target_organisation uuid)
returns table (address text, sealed_refresh text, sealed_access text, access_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.address, c.sealed_refresh, c.sealed_access, c.access_until
  from private.mail_connections c
  where c.organisation_id = target_organisation and c.state = 'connected';
$$;

/* Google renewed the access, so the connection works. The refresh token names the connection: one
   that was replaced meanwhile is left alone. */
create function public.keep_mail_access(
  target_organisation uuid, given_refresh text, access_token text, access_expires timestamptz
) returns void
language sql security definer set search_path = ''
as $$
  update private.mail_connections set sealed_access = access_token, access_until = access_expires,
    checked_at = now()
  where organisation_id = target_organisation and sealed_refresh = given_refresh;
$$;

/* Google no longer lets us send. That ends it at once, for everything that is waiting too, until
   someone connects again. */
create function public.break_mail_connection(
  target_organisation uuid, given_refresh text, reason text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  account text;
begin
  update private.mail_connections set state = 'broken', broken_because = reason, checked_at = now(),
    sealed_refresh = null, sealed_access = null, access_until = null, paused_until = null
  where organisation_id = target_organisation and sealed_refresh = given_refresh
  returning address into account;
  if account is null then return; end if;
  perform private.record(target_organisation, 'mail.broken',
    jsonb_build_object('address', account, 'reason', reason), null, null);
  perform private.notify_roles(target_organisation, array['owner', 'admin']::public.member_role[],
    'security.mail_broken', jsonb_build_object('address', account, 'reason', reason), null);
end;
$$;

/* Google asked for a break. */
create function public.pause_mail(target_organisation uuid, until timestamptz) returns void
language sql security definer set search_path = ''
as $$
  update private.mail_connections
  set paused_until = least(greatest(until, now() + interval '1 minute'), now() + interval '1 day')
  where organisation_id = target_organisation;
$$;

create function public.mail_status(target_organisation uuid)
returns table (
  state text, address text, because text, connected_by text, connected_at timestamptz,
  checked_at timestamptz, paused_until timestamptz, may_send boolean, waiting integer,
  sent_today integer
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  manages boolean := private.manages_mail(target_organisation);
begin
  if not private.reads_workforce(target_organisation) then raise exception 'not_allowed'; end if;
  return query
  select coalesce(c.state, 'none'), case when manages then c.address end, c.broken_because,
    case when manages then private.member_label(target_organisation, c.connected_by) end,
    c.connected_at, c.checked_at, case when c.paused_until > now() then c.paused_until end,
    private.sends_mail(target_organisation),
    (select count(*)::integer from public.mail_messages m
      where m.organisation_id = target_organisation and m.status in ('waiting', 'sending')),
    (select count(*)::integer from public.mail_messages m
      where m.organisation_id = target_organisation and m.status in ('sent', 'unclear')
        and m.ended_at > now() - interval '1 day')
  from (select 1) one
  left join private.mail_connections c on c.organisation_id = target_organisation;
end;
$$;

/* The organisation whose mailbox writes to the caller about their own account. */
create function public.my_mailbox() returns text
language sql stable security definer set search_path = ''
as $$
  select o.name from public.organisations o
  where o.id = private.mailbox_for(private.current_user_id());
$$;

create function public.change_mail_rules(
  target_organisation uuid, senders text, days integer, note text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  before public.organisation_settings;
  words text := nullif(btrim(note), '');
begin
  perform private.require_user();
  if not private.manages_mail(target_organisation) then raise exception 'not_allowed'; end if;
  select * into before from public.organisation_settings s
  where s.organisation_id = target_organisation for update;
  update public.organisation_settings s
  set email_senders = senders, reminder_days = days, invitation_note = words
  where s.organisation_id = target_organisation;
  if before.email_senders <> senders then
    perform private.record(target_organisation, 'mail.senders', jsonb_build_object('to', senders));
  end if;
  if before.reminder_days <> days then
    perform private.record(target_organisation, 'mail.reminder_days',
      jsonb_build_object('to', days::text));
  end if;
  if before.invitation_note is distinct from words then
    perform private.record(target_organisation, 'mail.note');
  end if;
end;
$$;

create or replace function public.change_organisation_setting(
  target_organisation uuid, setting text, enabled boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_user();
  if enabled is null or setting not in ('admins_read_pay', 'auditors_read_pay',
    'approve_payout_wallets', 'notify_approvers', 'notify_wallet_changes', 'email_invitations',
    'email_reminders', 'email_approvals', 'email_payments', 'email_payslips', 'email_documents',
    'email_people', 'email_announcements')
  or not private.has_role(target_organisation, case
    when setting like 'notify%' or setting like 'email%' then array['owner', 'admin']
    else array['owner'] end::public.member_role[])
  then
    raise exception 'not_allowed';
  end if;
  execute format('update public.organisation_settings set %I = $1 where organisation_id = $2', setting)
  using enabled, target_organisation;
  perform private.record(target_organisation, 'setting.changed',
    jsonb_build_object('setting', setting, 'to', case when enabled then 'on' else 'off' end));
end;
$$;

/* A message to the connected account itself. */
create function public.send_test_mail(target_organisation uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  account text;
  new_id uuid := gen_random_uuid();
begin
  if not private.manages_mail(target_organisation) then raise exception 'not_allowed'; end if;
  select c.address into account from private.mail_connections c
  where c.organisation_id = target_organisation and c.state = 'connected' for update;
  if account is null then raise exception 'no_mailbox'; end if;
  if (select count(*) from public.mail_messages m
      where m.organisation_id = target_organisation and m.kind = 'test'
        and m.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_emails';
  end if;
  insert into public.mail_messages (
    id, organisation_id, address, recipient, kind, idempotency_key, created_by
  ) values (new_id, target_organisation, account, account, 'test', 'test/' || new_id, caller);
  return new_id;
end;
$$;

-- An address of one's own -------------------------------------------------------------------------

/* Has the mailbox of one of the caller's organisations send a link to an address, to see whether it
   is theirs. Returns the name of that organisation. */
create function public.begin_address_check(
  new_address text, given_token_hash text, sealed_token text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  sender uuid := private.mailbox_for(caller);
  destination text := lower(btrim(new_address));
begin
  if sender is null then raise exception 'no_mailbox'; end if;
  if char_length(destination) > 254
    or destination !~ '^[^@\s<>",;:\\()\[\]]+@[^@\s<>",;:\\()\[\]]+\.[^@\s<>",;:\\()\[\]]+$' then
    raise exception 'bad_address';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('address/' || destination, 0));
  if (select count(*) from public.mail_messages m where m.kind = 'address.check'
      and m.user_id = caller and m.created_at > now() - interval '1 day') >= 5
    or (select count(*) from public.mail_messages m where m.kind = 'address.check'
      and m.details ->> 'to' = md5(destination) and m.created_at > now() - interval '1 day') >= 3 then
    raise exception 'too_many_emails';
  end if;
  insert into private.address_checks (user_id, address, token_hash)
  values (caller, destination, given_token_hash)
  on conflict (user_id) do update set address = excluded.address, token_hash = excluded.token_hash,
    expires_at = now() + interval '1 hour';
  -- Only the newest link works, so only that one is sent.
  update public.mail_messages set status = 'cancelled', error_code = 'outdated', ended_at = now(),
    address = null, details = details - 'token'
  where user_id = caller and kind = 'address.check' and status = 'waiting';
  insert into public.mail_messages (
    organisation_id, user_id, address, recipient, kind, details, idempotency_key, created_by
  ) values (
    sender, caller, destination, private.member_label(sender, caller), 'address.check',
    jsonb_build_object('token', sealed_token, 'to', md5(destination)),
    'address/' || given_token_hash, caller
  );
  return (select o.name from public.organisations o where o.id = sender);
end;
$$;

/* Uses up a link. For the server, which then sets the address on the account. */
create function public.take_address_check(given_token_hash text)
returns table (user_id uuid, address text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  delete from private.address_checks c
  where c.token_hash = given_token_hash and c.expires_at > now()
  returning c.user_id, c.address;
end;
$$;

/* Whoever confirms an address does so to hear from CONFPAY there. Each kind can be switched off. */
create function private.welcome_address() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.user_settings (user_id, email_enabled) values (new.id, true)
  on conflict (user_id) do update set email_enabled = true;
  return null;
end;
$$;
create trigger profiles_welcome_address after update of email on public.profiles
  for each row when (new.email is not null and old.email is distinct from new.email)
  execute function private.welcome_address();

-- Sending -----------------------------------------------------------------------------------------

/* Why a message must not go out any more, or null if it may. Asked right before it is sent. */
create function private.mail_obstacle(message public.mail_messages) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  about jsonb := message.details;
  run public.payroll_runs;
  still_true boolean := true;
begin
  if message.kind = 'test' then return null; end if;
  if message.kind = 'address.check' then
    return case when not exists (
      select 1 from private.address_checks c where c.user_id = message.user_id
        and message.idempotency_key = 'address/' || c.token_hash and c.expires_at > now()
    ) then 'outdated' end;
  end if;
  if message.kind = 'invitation' then
    return case
      when not exists (
        select 1 from public.invitations i where i.id = message.subject_id
          and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
      ) then 'outdated'
      when not (select s.email_invitations from public.organisation_settings s
                where s.organisation_id = message.organisation_id) then 'switched_off'
    end;
  end if;

  if not private.reached_by_email(
    message.user_id, message.organisation_id, private.notice_category(message.kind)
  ) then
    return 'switched_off';
  end if;

  if message.kind like 'payday.%' or message.kind like 'payroll.%' then
    select r.* into run from public.payroll_runs r
    where r.id = coalesce((about ->> 'id')::uuid, (
      select i.run_id from public.payroll_run_items i
      where i.id = (about ->> 'item')::uuid and i.excluded_reason is null
    ));
  end if;
  case
    when message.kind = 'payday.soon' then
      still_true := run.status in ('review_required', 'approved', 'execution_queued')
        and run.pay_date >= private.local_day(run.organisation_id, now());
    when message.kind = 'payday.approved' then
      still_true := run.status in ('approved', 'execution_queued');
    when message.kind = 'payroll.prepared' then
      still_true := run.status = 'review_required' and run.submitted_at is null;
    when message.kind = 'payroll.due' then
      still_true := run.status in ('review_required', 'approved', 'execution_queued');
    when message.kind like 'payroll.%' then
      still_true := run.status = split_part(message.kind, '.', 2);
    when message.kind = 'payment.requested' then
      still_true := exists (select 1 from public.payment_requests r
        where r.id = (about ->> 'payment')::uuid and r.status = 'pending');
    when message.kind = 'payment.approved' then
      still_true := exists (select 1 from public.payment_requests r
        where r.id = (about ->> 'payment')::uuid and r.status in ('approved', 'authorised'));
    when message.kind = 'payment.rejected' then
      still_true := exists (select 1 from public.payment_requests r
        where r.id = (about ->> 'payment')::uuid and r.status = 'rejected');
    when message.kind = 'payment.unsigned' then
      still_true := exists (select 1 from public.payment_requests r
        where r.id = (about ->> 'payment')::uuid and r.status = 'approved');
    -- Only what the server found on the blockchain says how a payment went.
    when message.kind = 'payment.sending' then
      still_true := exists (select 1 from public.payment_transfers t
        where t.id = (about ->> 'transfer')::uuid and t.status = 'submitted');
    when message.kind = 'payment.received' then
      still_true := exists (select 1 from public.payment_transfers t
        where t.id = (about ->> 'transfer')::uuid and t.status = 'confirmed');
    when message.kind = 'payment.failed' then
      still_true := exists (select 1 from public.payment_transfers t
        where t.id = (about ->> 'transfer')::uuid and t.status in ('failed', 'short')
          and not exists (select 1 from public.payment_transfers later
            where later.item_id = t.item_id and later.status = 'confirmed'));
    when message.kind = 'payslip.ready' then
      still_true := exists (select 1 from public.payslips p where p.id = (about ->> 'payslip')::uuid);
    when message.kind = 'announcement.posted' then
      still_true := exists (select 1 from public.announcements a
        where a.id = message.subject_id and a.by_email);
    else null;
  end case;
  return case when still_true then null else 'outdated' end;
end;
$$;

/* Takes up to `how_many` messages, a fair share for each mailbox, for two minutes. Google allows a
   private Gmail account about 500 emails in a day; we stop before that. */
create function public.claim_mail(how_many integer)
returns table (message_id uuid, organisation_id uuid)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  -- No answer in five minutes means that nobody knows. Sending again could mean sending twice.
  update public.mail_messages m set status = 'unclear', error_code = 'no_answer', ended_at = now(),
    address = null, details = m.details - 'token'
  where m.status = 'sending' and m.started_at < now() - interval '5 minutes';
  update public.mail_messages m set status = 'cancelled', error_code = 'too_late', ended_at = now(),
    address = null, claimed_until = null, details = m.details - 'token'
  where m.status = 'waiting' and m.created_at < now() - interval '1 day'
    and (m.claimed_until is null or m.claimed_until < now());

  return query
  with waiting as (
    select m.id, m.organisation_id as sender, row_number() over (
      partition by m.organisation_id
      -- What one person waits for goes before what is sent to everyone.
      order by m.kind = 'announcement.posted', m.next_try_at, m.created_at
    ) as place
    from public.mail_messages m
    join private.mail_connections c on c.organisation_id = m.organisation_id
    where m.status = 'waiting' and m.next_try_at <= now()
      and (m.claimed_until is null or m.claimed_until < now())
      and c.state = 'connected' and (c.paused_until is null or c.paused_until <= now())
  ), chosen as (
    select w.id from waiting w
    where w.place <= least(20, 400 - (
      select count(*) from public.mail_messages d where d.organisation_id = w.sender
        and d.status in ('sent', 'sending', 'unclear') and d.started_at > now() - interval '1 day'
    ))
    order by w.place limit greatest(least(how_many, 100), 0)
  )
  update public.mail_messages m set claimed_until = now() + interval '2 minutes'
  where m.id in (
    select l.id from public.mail_messages l where l.id in (select c.id from chosen c)
      and l.status = 'waiting' and (l.claimed_until is null or l.claimed_until < now())
    for update skip locked
  )
  returning m.id, m.organisation_id;
end;
$$;

/* The last look before a message goes out. Answers with what to write, or with nothing if it is not
   to be sent, now or at all. */
create function public.start_mail(target_message uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  message public.mail_messages;
  obstacle text;
  destination text;
begin
  select * into message from public.mail_messages where id = target_message for update;
  if not found or message.status <> 'waiting'
    or not exists (select 1 from private.mail_connections c
      where c.organisation_id = message.organisation_id and c.state = 'connected'
        and (c.paused_until is null or c.paused_until <= now())) then
    return null;
  end if;
  obstacle := private.mail_obstacle(message);
  destination := coalesce(message.address,
    (select p.email from public.profiles p where p.id = message.user_id));
  if obstacle is not null or destination is null then
    update public.mail_messages set status = 'cancelled', error_code = coalesce(obstacle, 'no_address'),
      ended_at = now(), claimed_until = null, address = null, details = details - 'token'
    where id = message.id;
    return null;
  end if;
  update public.mail_messages set status = 'sending', attempts = attempts + 1, started_at = now(),
    claimed_until = null, error_code = null
  where id = message.id;
  return jsonb_build_object(
    'kind', message.kind,
    'details', message.details,
    'to', destination,
    'name', (select nullif(coalesce(nullif(p.preferred_name, ''), p.full_name), '')
      from public.profiles p where p.id = message.user_id),
    'organisation', (select o.name from public.organisations o where o.id = message.organisation_id),
    -- Which side of CONFPAY the person sees it on.
    'workspace', case
      when message.kind in ('payment.requested', 'payment.approved', 'payment.rejected',
        'payment.unsigned', 'payment.extra', 'people.joined', 'people.payout_wallet',
        'document.received', 'test') or message.kind like 'payroll.%'
        or message.kind like 'security.mail%' then 'employer'
      when exists (select 1 from public.member_roles r where r.user_id = message.user_id
        and r.organisation_id = message.organisation_id and r.workspace = 'employee') then 'employee'
      else 'employer'
    end,
    'invitation', case when message.kind = 'invitation' then (
      select jsonb_build_object('id', i.id, 'wallet', i.wallet_address, 'role', i.role,
        'expires', i.expires_at, 'note', s.invitation_note,
        'by', private.member_label(i.organisation_id, i.invited_by))
      from public.invitations i
      join public.organisation_settings s on s.organisation_id = i.organisation_id
      where i.id = message.subject_id
    ) end,
    'announcement', case when message.kind = 'announcement.posted' then (
      select jsonb_build_object('title', a.title, 'body', a.body)
      from public.announcements a where a.id = message.subject_id
    ) end,
    -- Who stands behind a request, as anyone who may approve it can see.
    'by', case when message.kind in ('payment.requested', 'payment.approved', 'payment.rejected') then (
      select private.member_label(r.organisation_id, case
        when message.kind = 'payment.requested' then r.requested_by
        else (select d.user_id from public.payment_decisions d
          where d.request_id = r.id order by d.decided_at desc limit 1)
      end)
      from public.payment_requests r where r.id = (message.details ->> 'payment')::uuid
    ) end
  );
end;
$$;

/* How it went. "retry" tries again later, further apart each time, six times in all. */
create function public.finish_mail(
  target_message uuid, result text, error text default null, accepted_as text default null,
  wait_seconds integer default 0
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  message public.mail_messages;
  outcome text := result;
begin
  select * into message from public.mail_messages where id = target_message for update;
  if not found or message.status <> 'sending' then return null; end if;
  if result not in ('sent', 'retry', 'failed', 'unclear') then raise exception 'not_allowed'; end if;
  if result = 'retry' then
    outcome := case when message.attempts >= 6 then 'failed' else 'waiting' end;
  end if;
  update public.mail_messages set status = outcome, error_code = error, google_id = accepted_as,
    ended_at = case when outcome <> 'waiting' then now() end,
    next_try_at = case when outcome = 'waiting' then now() + greatest(
      make_interval(secs => greatest(coalesce(wait_seconds, 0), 0)),
      (array['1 minute', '5 minutes', '20 minutes', '1 hour', '3 hours'])[message.attempts]::interval
    ) else next_try_at end,
    -- Kept only where someone may still press "try again".
    address = case when outcome in ('waiting', 'failed') then address end,
    details = case when outcome in ('waiting', 'failed') then details else details - 'token' end
  where id = message.id;
  if outcome = 'failed' and message.kind = 'invitation' then
    perform private.notify(message.created_by, message.organisation_id, 'people.invitation_unsent',
      jsonb_build_object('to', message.recipient), null);
  end if;
  return outcome;
end;
$$;

/* Sending did not start after all, because the mailbox no longer works: it waits for the next one. */
create function public.release_mail(target_message uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.mail_messages set status = 'waiting', attempts = greatest(attempts - 1, 0),
    claimed_until = null, started_at = null
  where id = target_message and status = 'sending';
$$;

/* Someone wants a failed message to be tried again. */
create function public.retry_mail(target_message uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  message public.mail_messages;
begin
  perform private.require_user();
  select * into message from public.mail_messages where id = target_message for update;
  if not found or not private.manages_mail(message.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if message.status <> 'failed' or message.created_at < now() - interval '20 hours' then
    raise exception 'too_late';
  end if;
  if not private.mailbox_works(message.organisation_id) then raise exception 'no_mailbox'; end if;
  update public.mail_messages set status = 'waiting', attempts = 0, next_try_at = now(),
    ended_at = null, error_code = null
  where id = message.id;
end;
$$;

/* Connections that nobody has used for a while, to see whether they still work. */
create function public.claim_mail_checks(how_many integer) returns setof uuid
language sql security definer set search_path = ''
as $$
  update private.mail_connections c set checked_at = now()
  where c.organisation_id in (
    select d.organisation_id from private.mail_connections d
    where d.state = 'connected' and d.checked_at < now() - interval '12 hours'
    order by d.checked_at limit least(how_many, 20) for update skip locked
  ) returning c.organisation_id;
$$;

create function public.accept_mail_ticket(given_ticket text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update private.mailer set ticket = null, ticket_until = null, answered_at = now()
  where ticket = given_ticket and ticket_until > now();
  if not found then raise exception 'ticket_refused'; end if;
end;
$$;

/* Asks the site to send, if there is anything to send. The database cannot do that itself. */
create function private.call_mailer() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  site text;
  new_ticket text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (
    select 1 from public.mail_messages m
    join private.mail_connections c on c.organisation_id = m.organisation_id
    where c.state = 'connected' and (c.paused_until is null or c.paused_until <= now()) and (
      m.status = 'waiting' and m.next_try_at <= now()
        and (m.claimed_until is null or m.claimed_until < now())
      or m.status = 'sending' and m.started_at < now() - interval '5 minutes'
    )
  ) and not exists (
    select 1 from private.mail_connections c
    where c.state = 'connected' and c.checked_at < now() - interval '12 hours'
  ) then
    return 'nothing due';
  end if;
  select r.site_url into site from private.reconciler r;
  if site is null then return 'site unknown'; end if;
  update private.mailer
  set ticket = new_ticket, ticket_until = now() + interval '2 minutes', asked_at = now();
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    return 'cannot call';
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 55000)'
  using site || '/api/mail/deliver',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || new_ticket),
    '{}'::jsonb;
  return 'asked';
end;
$$;

/* Nothing is kept for longer than it is of use. */
create function private.tidy_mail() returns void
language sql security definer set search_path = ''
as $$
  delete from private.mail_attempts where expires_at < now();
  delete from private.address_checks where expires_at < now();
  update public.mail_messages set status = 'cancelled', error_code = 'too_late', ended_at = now(),
    address = null, claimed_until = null, details = details - 'token'
  where status = 'waiting' and created_at < now() - interval '1 day';
  update public.mail_messages set address = null, details = details - 'token'
  where status = 'failed' and created_at < now() - interval '1 day'
    and (address is not null or details ? 'token');
  delete from public.mail_messages where created_at < now() - interval '90 days';
$$;

-- What the copilot writes --------------------------------------------------------------------------

/* As before. A message can also be drafted by someone who may write to people but not read pay. */
create function private.takes_draft(target_organisation uuid, tool_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when tool_name = 'create_message_draft' then private.runs_workforce(target_organisation)
    else private.prepares_payroll(target_organisation) end;
$$;

create or replace function public.record_copilot_action(
  target_request uuid, tool_name text, result text, about jsonb default '{}',
  draft text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  request public.copilot_requests;
  new_action uuid;
begin
  select * into request from public.copilot_requests r
  where r.id = target_request and r.user_id = caller and r.status = 'running';
  if not found or not private.reads_workforce(request.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if draft is null and result not in ('done', 'refused', 'failed') then
    raise exception 'not_allowed';
  end if;
  if draft is not null and not private.takes_draft(request.organisation_id, tool_name) then
    raise exception 'not_allowed';
  end if;
  insert into public.copilot_actions (request_id, organisation_id, user_id, tool, outcome, details)
  values (request.id, request.organisation_id, caller, tool_name,
    case when draft is null then result else 'proposed' end, coalesce(about, '{}'))
  returning id into new_action;
  if draft is not null then
    insert into public.copilot_proposals (action_id, sealed) values (new_action, draft);
  end if;
  return new_action;
end;
$$;

create or replace function public.claim_copilot_proposal(target_action uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  action public.copilot_actions;
  proposal public.copilot_proposals;
begin
  select * into action from public.copilot_actions a where a.id = target_action for update;
  if not found or action.user_id <> caller
    or not private.takes_draft(action.organisation_id, action.tool) then
    raise exception 'not_allowed';
  end if;
  if action.outcome = 'confirming' and action.decided_at > now() - interval '2 minutes' then
    raise exception 'proposal_busy';
  end if;
  if action.outcome not in ('proposed', 'confirming') then raise exception 'proposal_decided'; end if;
  select * into proposal from public.copilot_proposals p where p.action_id = action.id;
  if not found or proposal.expires_at <= now() then raise exception 'proposal_expired'; end if;
  update public.copilot_actions set outcome = 'confirming', decided_at = now() where id = action.id;
  return proposal.sealed;
end;
$$;

/* As before. A message is confirmed with the announcement it became, or with `saved_note` once it is
   the organisation's note in invitations. */
drop function public.settle_copilot_proposal(uuid, text, uuid);
create function public.settle_copilot_proposal(
  target_action uuid, result text, saved_run uuid default null,
  saved_announcement uuid default null, saved_note boolean default false
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  action public.copilot_actions;
  run public.payroll_runs;
  message_title text;
begin
  select * into action from public.copilot_actions a where a.id = target_action for update;
  if not found or action.user_id <> caller
    or not private.reads_workforce(action.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if result = 'confirmed' and action.outcome = 'confirming' then
    if action.tool = 'create_message_draft' then
      if saved_note then
        select 'Note in invitations' into message_title from public.organisation_settings s
        where s.organisation_id = action.organisation_id and s.invitation_note is not null;
      else
        select a.title into message_title from public.announcements a
        where a.id = saved_announcement and a.organisation_id = action.organisation_id
          and a.posted_by = caller and a.created_at >= action.created_at;
      end if;
      if message_title is null then raise exception 'not_allowed'; end if;
      perform private.record(action.organisation_id, 'copilot.message_used',
        jsonb_build_object('title', message_title));
    else
      select * into run from public.payroll_runs r
      where r.id = saved_run and r.organisation_id = action.organisation_id;
      if not found then raise exception 'not_allowed'; end if;
      perform private.record(action.organisation_id, 'copilot.draft_saved',
        jsonb_build_object('run', run.name));
    end if;
  elsif not (result = 'discarded' and action.outcome = 'proposed')
    and not (result = 'proposed' and action.outcome = 'confirming') then
    raise exception 'proposal_decided';
  end if;
  update public.copilot_actions set outcome = result, run_id = run.id,
    decided_at = case when result <> 'proposed' then now() end
  where id = action.id;
  if result <> 'proposed' then
    delete from public.copilot_proposals p where p.action_id = action.id;
  end if;
end;
$$;

-- Access ------------------------------------------------------------------------------------------

alter table private.mail_connections enable row level security;
alter table private.mail_attempts enable row level security;
alter table private.address_checks enable row level security;
alter table private.mailer enable row level security;
revoke all on private.mail_connections, private.mail_attempts, private.address_checks, private.mailer
from public, anon, authenticated;

alter table public.mail_messages enable row level security;
revoke all on public.mail_messages from anon, authenticated, service_role;
-- Not the address and not the details.
grant select (id, organisation_id, recipient, kind, subject_id, status, attempts, error_code,
  next_try_at, created_at, ended_at) on public.mail_messages to authenticated;
/* A change to someone's own account is nobody else's business, so those are left out. */
create policy "Owners and admins see how emails are getting on"
  on public.mail_messages for select to authenticated using (
    (kind not like 'security.%' or kind like 'security.mail%')
    and private.has_role(organisation_id, array['owner', 'admin']::public.member_role[])
  );

revoke all on function
  private.manages_mail(uuid), private.sends_mail(uuid), private.mailbox_works(uuid),
  private.notice_category(text), private.mailbox_for(uuid),
  private.reached_by_email(uuid, uuid, text), private.queue_notice(uuid, uuid, text, jsonb),
  private.hidden_address(text), private.shares_account(private.mail_connections),
  private.welcome_address(), private.mail_obstacle(public.mail_messages), private.call_mailer(),
  private.tidy_mail(), private.takes_draft(uuid, text)
from public;
revoke all on function
  public.post_announcement(uuid, text, text, text, boolean), public.announcement_reach(uuid),
  public.upcoming_reminders(uuid), public.remind_of_payday(uuid),
  public.email_invitation(uuid, text), public.mail_progress(uuid, text),
  public.begin_mail_connection(uuid, text, text), public.take_mail_attempt(text),
  public.save_mail_connection(uuid, uuid, text, text, text, text, timestamptz, text),
  public.end_mail_connection(uuid, uuid), public.open_mail_connection(uuid),
  public.keep_mail_access(uuid, text, text, timestamptz),
  public.break_mail_connection(uuid, text, text), public.pause_mail(uuid, timestamptz),
  public.mail_status(uuid), public.my_mailbox(),
  public.change_mail_rules(uuid, text, integer, text), public.send_test_mail(uuid),
  public.begin_address_check(text, text, text), public.take_address_check(text),
  public.claim_mail(integer), public.start_mail(uuid),
  public.finish_mail(uuid, text, text, text, integer), public.release_mail(uuid),
  public.retry_mail(uuid), public.claim_mail_checks(integer), public.accept_mail_ticket(text),
  public.settle_copilot_proposal(uuid, text, uuid, uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.post_announcement(uuid, text, text, text, boolean), public.announcement_reach(uuid),
  public.upcoming_reminders(uuid), public.remind_of_payday(uuid),
  public.email_invitation(uuid, text), public.mail_progress(uuid, text),
  public.begin_mail_connection(uuid, text, text), public.take_mail_attempt(text),
  public.mail_status(uuid), public.my_mailbox(),
  public.change_mail_rules(uuid, text, integer, text), public.send_test_mail(uuid),
  public.begin_address_check(text, text, text), public.retry_mail(uuid),
  public.settle_copilot_proposal(uuid, text, uuid, uuid, boolean)
to authenticated;
grant execute on function
  public.save_mail_connection(uuid, uuid, text, text, text, text, timestamptz, text),
  public.end_mail_connection(uuid, uuid), public.open_mail_connection(uuid),
  public.keep_mail_access(uuid, text, text, timestamptz),
  public.break_mail_connection(uuid, text, text), public.pause_mail(uuid, timestamptz),
  public.take_address_check(text), public.claim_mail(integer), public.start_mail(uuid),
  public.finish_mail(uuid, text, text, text, integer), public.release_mail(uuid),
  public.claim_mail_checks(integer), public.accept_mail_ticket(text)
to service_role;

-- Every minute ------------------------------------------------------------------------------------

/* Without pg_cron and pg_net (the tests have neither), messages leave when someone does something
   that sends one. */
do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('confpay-mail', '* * * * *', 'select private.call_mailer()');
    perform cron.schedule('confpay-mail-tidy', '53 3 * * *', 'select private.tidy_mail()');
  end if;
end;
$$;

commit;
