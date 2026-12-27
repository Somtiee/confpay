/*
 * Undoes supabase/migrations/20270104000000_mail.sql. Connected mailboxes and the record of emails are
 * deleted. End CONFPAY's access under "Third-party apps" of each Google account as well, or
 * disconnect in CONFPAY first, which does that.
 */
begin;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('confpay-mail', 'confpay-mail-tidy');
  end if;
end;
$$;

-- The app before this has no words for these.
delete from public.notifications
where kind like 'security.mail%' or kind = 'people.invitation_unsent';
-- It cannot confirm a drafted message either.
delete from public.copilot_actions where tool = 'create_message_draft' and outcome in ('proposed', 'confirming');

drop trigger profiles_welcome_address on public.profiles;
drop function public.post_announcement(uuid, text, text, text, boolean);
drop function public.announcement_reach(uuid),
  public.upcoming_reminders(uuid),
  public.remind_of_payday(uuid),
  public.email_invitation(uuid, text),
  public.mail_progress(uuid, text),
  public.begin_mail_connection(uuid, text, text),
  public.take_mail_attempt(text),
  public.save_mail_connection(uuid, uuid, text, text, text, text, timestamptz, text),
  public.end_mail_connection(uuid, uuid),
  public.open_mail_connection(uuid),
  public.keep_mail_access(uuid, text, text, timestamptz),
  public.break_mail_connection(uuid, text, text),
  public.pause_mail(uuid, timestamptz),
  public.mail_status(uuid),
  public.my_mailbox(),
  public.change_mail_rules(uuid, text, integer, text),
  public.send_test_mail(uuid),
  public.begin_address_check(text, text, text),
  public.take_address_check(text),
  public.claim_mail(integer),
  public.start_mail(uuid),
  public.finish_mail(uuid, text, text, text, integer),
  public.release_mail(uuid),
  public.retry_mail(uuid),
  public.claim_mail_checks(integer),
  public.accept_mail_ticket(text),
  public.settle_copilot_proposal(uuid, text, uuid, uuid, boolean);

-- As they were in 20270103000000_employee_portal.sql.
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

create or replace function private.announce_paydays(at timestamptz default now()) returns integer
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

create or replace function public.post_announcement(target_organisation uuid, heading text, message text)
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

-- As it was in 20261229000000_workforce.sql.
create or replace function public.change_organisation_setting(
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

-- As they were in 20270101000000_copilot.sql.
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
  if draft is not null and not private.prepares_payroll(request.organisation_id) then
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
    or not private.prepares_payroll(action.organisation_id) then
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

create or replace function public.settle_copilot_proposal(
  target_action uuid, result text, saved_run uuid default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  action public.copilot_actions;
  run public.payroll_runs;
begin
  select * into action from public.copilot_actions a where a.id = target_action for update;
  if not found or action.user_id <> caller
    or not private.reads_workforce(action.organisation_id) then
    raise exception 'not_allowed';
  end if;
  if result = 'confirmed' and action.outcome = 'confirming' then
    select * into run from public.payroll_runs r
    where r.id = saved_run and r.organisation_id = action.organisation_id;
    if not found then raise exception 'not_allowed'; end if;
    perform private.record(action.organisation_id, 'copilot.draft_saved',
      jsonb_build_object('run', run.name));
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

revoke all on function public.post_announcement(uuid, text, text),
  public.settle_copilot_proposal(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.post_announcement(uuid, text, text),
  public.settle_copilot_proposal(uuid, text, uuid) to authenticated;

drop function private.queue_notice(uuid, uuid, text, jsonb);
drop function private.manages_mail(uuid),
  private.sends_mail(uuid),
  private.mailbox_works(uuid),
  private.notice_category(text),
  private.mailbox_for(uuid),
  private.reached_by_email(uuid, uuid, text),
  private.hidden_address(text),
  private.welcome_address(),
  private.call_mailer(),
  private.tidy_mail(),
  private.takes_draft(uuid, text);
drop function private.shares_account(private.mail_connections),
  private.mail_obstacle(public.mail_messages);

drop table public.mail_messages, private.mailer, private.address_checks, private.mail_attempts,
  private.mail_connections;

-- As it was in 20261229000000_workforce.sql.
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
alter table public.email_deliveries enable row level security;
revoke all on public.email_deliveries from anon, authenticated;
grant select on public.email_deliveries to authenticated;
create policy "People read what was emailed to them" on public.email_deliveries for select to authenticated
  using (user_id = (select private.current_user_id()));

drop policy "People read the announcements that are meant for them" on public.announcements;
create policy "Everyone in an organisation reads its announcements" on public.announcements
  for select to authenticated using (exists (
    select 1 from public.member_roles r where r.organisation_id = announcements.organisation_id
      and r.user_id = (select private.current_user_id())
  ));
alter table public.announcements drop column audience, drop column by_email;

alter table public.organisation_settings
  alter column email_invitations set default false,
  drop column email_reminders, drop column email_approvals, drop column email_payments,
  drop column email_payslips, drop column email_documents, drop column email_people,
  drop column email_announcements, drop column email_senders, drop column reminder_days,
  drop column invitation_note;
alter table public.user_settings
  drop column app_reminders, drop column app_approvals, drop column app_payslips,
  drop column email_enabled, drop column email_reminders, drop column email_approvals,
  drop column email_payslips, drop column email_announcements, drop column email_security,
  alter column email_payments set default false,
  alter column email_people set default false,
  alter column email_documents set default false;

commit;
