/*
 * Undoes supabase/migrations/20261229000000_workforce.sql. It deletes employment records, agreed pay,
 * the list of documents, notifications and settings. Members, roles, wallets, invitations and payments
 * stay. The files themselves stay in the storage bucket "documents": delete it by hand.
 */
begin;

drop trigger organisations_add_settings on public.organisations;
drop trigger personal_wallets_history on public.personal_wallets;
drop trigger treasury_wallets_history on public.treasury_wallets;
drop trigger payment_requests_notify on public.payment_requests;
drop trigger payment_transfers_notify on public.payment_transfers;
drop trigger personal_wallets_notify on public.personal_wallets;
drop trigger wallets_notify on public.wallets;
drop trigger invitations_link_worker on public.invitations;
drop trigger member_roles_follow on public.member_roles;

-- First what the tables' own rules do not depend on.
drop function public.workforce_summary(uuid);
drop function public.change_organisation_setting(uuid, text, boolean);
drop function public.invite_workers(uuid, jsonb);
drop function public.set_worker_status(uuid, text);
drop function public.delete_worker(uuid);
drop function public.approve_payout_wallet(uuid, text);
drop function public.set_compensation(uuid, text, text, date);
drop function public.open_compensation(uuid);
drop function public.open_document(uuid);
drop function public.share_document(uuid, boolean);
drop function public.delete_document(uuid);
drop function public.my_employment();
drop function public.end_wallet_session(uuid);
drop function public.record_document(uuid, uuid, uuid, uuid, text, text, boolean, uuid, text, text, integer);
drop function public.may_add_document(uuid, uuid, uuid, text);

drop function public.my_payments();
alter table public.invitations drop column worker_id;

create or replace function private.is_payout_wallet(
  target_organisation uuid, target_user uuid, target_address text
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.owns_wallet(target_user, target_address) and exists (
    select 1 from public.personal_wallets w
    join public.member_roles r on r.user_id = w.user_id
    where w.user_id = target_user and lower(w.address) = lower(target_address)
      and r.organisation_id = target_organisation and r.workspace = 'employee'
  );
$$;

create or replace function public.create_invitation(
  target_organisation uuid, invitee_wallet text, invitee_role public.member_role
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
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

  insert into public.invitations (organisation_id, wallet_address, role, invited_by)
  values (target_organisation, invitee_wallet, invitee_role, caller) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.start_wallet_session(
  new_session uuid, target_user uuid, wallet_address text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.wallet_sessions where expires_at < now() - interval '30 days';
  insert into public.wallet_sessions (session_id, user_id, wallet_id)
  select new_session, user_id, id from public.wallets
  where user_id = target_user and lower(address) = lower(wallet_address) and status = 'verified';
  if not found then raise exception 'not_allowed'; end if;
end;
$$;

create or replace function public.my_payments() returns table (
  id uuid, organisation_id uuid, reference text, status text, payer_address text,
  recipient_address text, tx_hash text, encrypted_amount text, block_number bigint,
  started_at timestamptz, confirmed_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, r.organisation_id, r.reference, t.status, r.treasury_address, i.recipient_address,
    t.tx_hash, t.encrypted_amount, t.block_number, t.started_at, t.confirmed_at
  from public.payment_items i
  join public.payment_requests r on r.id = i.request_id
  join public.payment_transfers t on t.item_id = i.id
  where i.recipient_id = (select private.current_user_id())
    and t.status in ('submitted', 'confirmed')
  order by t.started_at desc;
$$;

drop table public.email_deliveries, public.notifications, public.document_versions, public.documents,
  public.payment_destination_history, public.compensation, public.workers,
  public.organisation_settings, public.user_settings cascade;

-- Those that took a row of a dropped table went with it.
drop function private.may_add_document(uuid, uuid, uuid, text);
drop function private.set_pay(uuid, uuid, text, text, date);
drop function private.invite(uuid, uuid, text, public.member_role, uuid);
drop function private.audit_worker();
drop function private.follow_member_role();
drop function private.link_worker();
drop function private.notify_sign_in_wallet();
drop function private.notify_payout_wallet();
drop function private.notify_payment_transfer();
drop function private.notify_payment_request();
drop function private.notify_roles(uuid, public.member_role[], text, jsonb, uuid);
drop function private.notify(uuid, uuid, text, jsonb, uuid);
drop function private.reads_payout_history(uuid, timestamptz);
drop function private.keep_treasury_history();
drop function private.keep_payout_history();
drop function private.tidy_worker();
drop function private.may_edit_worker(uuid, uuid);
drop function private.reads_pay(uuid);
drop function private.runs_workforce(uuid);
drop function private.reads_workforce(uuid);
drop function private.add_organisation_settings();

revoke all on all functions in schema private from public;
revoke all on function public.create_invitation(uuid, text, public.member_role),
  public.start_wallet_session(uuid, uuid, text), public.my_payments() from public, anon, authenticated;
grant execute on function public.create_invitation(uuid, text, public.member_role),
  public.my_payments() to authenticated;
grant execute on function public.start_wallet_session(uuid, uuid, text) to service_role;

commit;
