-- Undoes 20261227000000_wallet_identity.sql: email sign-in works again with the app version before it.
-- Tested by tests/database/identity.test.ts. Take a backup first. This deletes, for good, everything
-- that only exists with wallets: sign-in wallets and sessions, payment policies, requests and
-- approvals, and invitations addressed to a wallet. Organisations, roles, profiles, payout addresses
-- and the audit log stay. People who only ever signed in with a wallet have no way in afterwards.

-- Objects the migration added -----------------------------------------------------------------

drop trigger wallets_audit on public.wallets;
drop table public.payment_authorisations, public.payment_decisions, public.payment_requests,
  public.payment_executors, public.payment_policies, public.wallet_challenges,
  public.wallet_sessions, public.wallets cascade;
drop policy "People read their own roles, the employer side reads all" on public.member_roles;
drop policy "People read their own membership, the employer side reads all" on public.organisation_members;
drop policy "People read their own wallet, managers read their workforce" on public.personal_wallets;
drop policy "People edit their own profile" on public.profiles;
drop policy "People read their own profile, managers read their workforce" on public.profiles;
drop function
  private.current_user_id(),
  private.signed_in_recently(uuid),
  private.contact_email(text),
  private.member_label(uuid,uuid),
  private.record(uuid,text,jsonb,uuid,uuid),
  private.audit_sign_in_wallet(),
  private.audit_payment_request(),
  private.require_user(),
  private.owns_wallet(uuid,text),
  public.end_wallet_sessions(boolean),
  public.set_primary_wallet(uuid),
  public.remove_wallet(uuid),
  public.set_payout_wallet(uuid),
  public.create_organisation(text,text),
  public.preview_invitation(uuid),
  public.my_invitations(),
  public.accept_invitation(uuid),
  public.set_payment_policy(uuid,integer,boolean),
  public.set_payment_executor(uuid,uuid,boolean),
  public.request_payment(uuid,text,text,integer),
  public.decide_payment(uuid,boolean),
  public.cancel_payment(uuid),
  public.issue_wallet_challenge(text,text,text,text,uuid,uuid),
  public.wallet_account(text),
  public.verify_wallet(uuid,text,text),
  public.start_wallet_session(uuid,uuid,text),
  public.link_wallet(uuid,uuid,text,text),
  public.save_treasury_wallet(uuid,uuid,text,text),
  public.authorise_payment(uuid,uuid,text,text,text),
  private.assign_wallet_to_account(text,text);
-- Same arguments as before, different result.
drop function public.create_invitation(uuid, text, public.member_role);

-- Tables as they were -------------------------------------------------------------------------

alter table public.treasury_wallets rename to organisation_wallets;
alter table public.organisation_wallets drop column kind, drop column chain_id,
  drop column verified_at, drop column verified_by;
comment on table public.personal_wallets is null;
grant insert, update on public.personal_wallets, public.organisation_wallets to authenticated;

delete from public.invitations where email is null;
drop index public.invitations_one_open_per_workspace;
alter table public.invitations drop column wallet_address, alter column email set not null,
  -- The old tokens are gone, and every old invitation was cancelled. These match no link.
  add column token_hash text not null unique default gen_random_uuid()::text;
alter table public.invitations alter column token_hash drop default;
create unique index invitations_one_open_per_workspace
  on public.invitations (organisation_id, email, private.workspace_of(role))
  where accepted_at is null and revoked_at is null;

alter table public.organisation_members drop column wallet_address;
alter table public.organisations drop column terms_version, drop column terms_accepted_at,
  drop column terms_accepted_by;
alter table public.audit_log drop column actor_label, drop column subject_label;
update public.profiles p set email = coalesce(u.email, '') from auth.users u where u.id = p.id;
alter table public.profiles alter column email set default '', alter column email set not null;

-- Functions as they were ----------------------------------------------------------------------

create or replace function private.create_profile_for_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Metadata is supplied by the person signing up, or by Google: display only, never authorisation.
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(
    new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''
  ), 120));
  return new;
end;
$function$;

create or replace function private.has_role(target_organisation uuid, allowed member_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation
      and r.user_id = (select auth.uid())
      and r.role = any (allowed)
  );
$function$;

create or replace function private.manages_user(target_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.member_roles mine
    join public.organisation_members theirs using (organisation_id)
    where mine.user_id = (select auth.uid())
      and mine.workspace = 'employer'
      and theirs.user_id = target_user
  );
$function$;

create or replace function public.create_organisation(organisation_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := (select auth.uid());
  new_id uuid;
begin
  if caller is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if private.verified_email() is null then raise exception 'email_not_verified'; end if;

  insert into public.organisations (name) values (btrim(organisation_name)) returning id into new_id;
  insert into public.organisation_members (organisation_id, user_id) values (new_id, caller);
  insert into public.member_roles (organisation_id, user_id, role) values (new_id, caller, 'owner');
  return new_id;
end;
$function$;

create or replace function private.copy_changed_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$function$;

create or replace function private.hash_token(token text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select encode(sha256(convert_to(token, 'UTF8')), 'hex'); $function$;

create or replace function private.verified_email()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select lower(email) from auth.users
  where id = (select auth.uid()) and email_confirmed_at is not null;
$function$;

create or replace function private.name_audit_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  select email into new.actor_email from public.profiles where id = new.actor_id;
  select email into new.subject_email from public.profiles where id = new.subject_id;
  return new;
end;
$function$;

create or replace function private.audit_member_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and old.role = new.role then return null; end if;
  insert into public.audit_log (organisation_id, actor_id, action, subject_id, details)
  values (
    coalesce(new.organisation_id, old.organisation_id),
    (select auth.uid()),
    case tg_op when 'INSERT' then 'role.granted' when 'UPDATE' then 'role.changed'
      else 'role.removed' end,
    coalesce(new.user_id, old.user_id),
    jsonb_strip_nulls(jsonb_build_object('from', old.role, 'to', new.role))
  );
  return null;
end;
$function$;

create or replace function private.audit_invitation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  event text := case
    when tg_op = 'INSERT' then 'invitation.created'
    when old.accepted_at is null and new.accepted_at is not null then 'invitation.accepted'
    when old.revoked_at is null and new.revoked_at is not null then 'invitation.revoked'
  end;
begin
  if event is not null then
    insert into public.audit_log (organisation_id, actor_id, action, subject_id, details)
    values (new.organisation_id, (select auth.uid()), event, new.accepted_by,
      jsonb_build_object('email', new.email, 'role', new.role));
  end if;
  return null;
end;
$function$;

create or replace function private.audit_organisation_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  insert into public.audit_log (organisation_id, actor_id, action, details)
  values (new.organisation_id, (select auth.uid()), 'organisation_wallet.changed',
    jsonb_strip_nulls(jsonb_build_object('from', old.address, 'to', new.address)));
  return null;
end;
$function$;

create or replace function private.audit_personal_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  insert into public.audit_log (organisation_id, actor_id, action, subject_id, details)
  select m.organisation_id, (select auth.uid()), 'personal_wallet.changed', new.user_id,
    jsonb_strip_nulls(jsonb_build_object('from', old.address, 'to', new.address))
  from public.organisation_members m where m.user_id = new.user_id;
  return null;
end;
$function$;

create or replace function public.create_invitation(target_organisation uuid, invitee_email text, invitee_role member_role)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := (select auth.uid());
  address text := lower(btrim(invitee_email));
  target_workspace public.workspace := private.workspace_of(invitee_role);
  -- Two version 4 UUIDs: 244 random bits.
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  open_invitation public.invitations;
begin
  if not private.may_grant(caller, target_organisation, invitee_role) then
    raise exception 'not_allowed';
  end if;
  if exists (
    select 1 from public.member_roles r join auth.users u on u.id = r.user_id
    where r.organisation_id = target_organisation
      and r.workspace = target_workspace and lower(u.email) = address
  ) then
    raise exception 'already_member';
  end if;

  select * into open_invitation from public.invitations i
  where i.organisation_id = target_organisation and i.email = address
    and private.workspace_of(i.role) = target_workspace
    and i.accepted_at is null and i.revoked_at is null
  for update;
  if found then
    if not private.may_grant(caller, target_organisation, open_invitation.role) then
      raise exception 'not_allowed';
    end if;
    update public.invitations set revoked_at = now() where id = open_invitation.id;
  end if;

  insert into public.invitations (organisation_id, email, role, token_hash, invited_by)
  values (target_organisation, address, invitee_role, private.hash_token(token), caller);
  return token;
end;
$function$;

create or replace function public.revoke_invitation(invitation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  invitation public.invitations;
begin
  select * into invitation from public.invitations where id = invitation_id for update;
  if not found or not private.may_grant(
    (select auth.uid()), invitation.organisation_id, invitation.role
  ) then
    raise exception 'not_allowed';
  end if;
  if invitation.accepted_at is not null then raise exception 'invitation_used'; end if;
  update public.invitations set revoked_at = now() where id = invitation_id and revoked_at is null;
end;
$function$;

create or replace function public.preview_invitation(invitation_token text)
 RETURNS TABLE(problem text, organisation_name text, email text, role member_role)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  invitation public.invitations;
begin
  select * into invitation from public.invitations i
  where i.token_hash = private.hash_token(invitation_token);
  problem := private.invitation_problem(invitation);
  if problem is null then
    select o.name into organisation_name from public.organisations o
    where o.id = invitation.organisation_id;
    email := invitation.email;
    role := invitation.role;
  end if;
  return next;
end;
$function$;

create or replace function public.accept_invitation(invitation_token text)
 RETURNS TABLE(organisation_id uuid, workspace workspace)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
-- "organisation_id" is both a result column and a table column here.
#variable_conflict use_column
declare
  caller uuid := (select auth.uid());
  invitation public.invitations;
  problem text;
begin
  if caller is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  -- The lock makes a second, simultaneous attempt wait and then find the invitation used.
  select * into invitation from public.invitations i
  where i.token_hash = private.hash_token(invitation_token) for update;
  problem := private.invitation_problem(invitation);
  if problem is not null then raise exception '%', problem; end if;
  if private.verified_email() is distinct from invitation.email then
    raise exception 'invitation_wrong_account';
  end if;

  insert into public.organisation_members (organisation_id, user_id)
  values (invitation.organisation_id, caller) on conflict do nothing;
  insert into public.member_roles (organisation_id, user_id, role)
  values (invitation.organisation_id, caller, invitation.role) on conflict do nothing;
  -- An invitation adds someone. It never changes a role they already have.
  if not found then raise exception 'already_member'; end if;

  update public.invitations set accepted_at = now(), accepted_by = caller where id = invitation.id;
  return query select invitation.organisation_id, private.workspace_of(invitation.role);
end;
$function$;

create or replace function public.change_member_role(target_organisation uuid, target_user uuid, new_role member_role)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := (select auth.uid());
  old_role public.member_role;
begin
  -- One change to an organisation's roles at a time, or two owners could demote each other.
  perform 1 from public.organisations where id = target_organisation for update;
  select r.role into old_role from public.member_roles r
  where r.organisation_id = target_organisation and r.user_id = target_user
    and r.workspace = private.workspace_of(new_role);
  if old_role is null
    or not private.may_grant(caller, target_organisation, old_role)
    or not private.may_grant(caller, target_organisation, new_role)
  then
    raise exception 'not_allowed';
  end if;
  if old_role = 'owner' and new_role <> 'owner' and not private.has_other_owner(
    target_organisation, target_user
  ) then
    raise exception 'last_owner';
  end if;

  update public.member_roles r set role = new_role
  where r.organisation_id = target_organisation and r.user_id = target_user
    and r.workspace = private.workspace_of(new_role);
end;
$function$;

create or replace function public.remove_member_role(target_organisation uuid, target_user uuid, target_workspace workspace)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  old_role public.member_role;
begin
  perform 1 from public.organisations where id = target_organisation for update;
  select r.role into old_role from public.member_roles r
  where r.organisation_id = target_organisation and r.user_id = target_user
    and r.workspace = target_workspace;
  if old_role is null
    or not private.may_grant((select auth.uid()), target_organisation, old_role)
  then
    raise exception 'not_allowed';
  end if;
  if old_role = 'owner' and not private.has_other_owner(target_organisation, target_user) then
    raise exception 'last_owner';
  end if;

  delete from public.member_roles r
  where r.organisation_id = target_organisation and r.user_id = target_user
    and r.workspace = target_workspace;
  delete from public.organisation_members m
  where m.organisation_id = target_organisation and m.user_id = target_user
    and not exists (
      select 1 from public.member_roles r
      where r.organisation_id = target_organisation and r.user_id = target_user
    );
end;
$function$;

-- Access rules as they were -------------------------------------------------------------------

create policy "People read their own roles, the employer side reads all" on public.member_roles for select to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR private.has_role(organisation_id, ARRAY['owner'::member_role, 'admin'::member_role, 'payroll_manager'::member_role, 'auditor'::member_role])));
create policy "People read their own membership, the employer side reads all" on public.organisation_members for select to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR private.has_role(organisation_id, ARRAY['owner'::member_role, 'admin'::member_role, 'payroll_manager'::member_role, 'auditor'::member_role])));
create policy "Owners and admins add the organisation wallet" on public.organisation_wallets for insert to authenticated
  with check (private.has_role(organisation_id, ARRAY['owner'::member_role, 'admin'::member_role]));
create policy "Owners and admins change the organisation wallet" on public.organisation_wallets for update to authenticated
  using (private.has_role(organisation_id, ARRAY['owner'::member_role, 'admin'::member_role]))
  with check (private.has_role(organisation_id, ARRAY['owner'::member_role, 'admin'::member_role]));
create policy "People add their own wallet" on public.personal_wallets for insert to authenticated
  with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "People change their own wallet" on public.personal_wallets for update to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)))
  with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "People read their own wallet, managers read their workforce" on public.personal_wallets for select to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR private.manages_user(user_id)));
create policy "People edit their own profile" on public.profiles for update to authenticated
  using ((id = ( SELECT auth.uid() AS uid)))
  with check ((id = ( SELECT auth.uid() AS uid)));
create policy "People read their own profile, managers read their workforce" on public.profiles for select to authenticated
  using (((id = ( SELECT auth.uid() AS uid)) OR private.manages_user(id)));

revoke all on all functions in schema private from public;
grant execute on function private.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.manages_user(uuid) to authenticated;
revoke all on function
  public.create_organisation(text),
  public.create_invitation(uuid, text, public.member_role),
  public.preview_invitation(text),
  public.accept_invitation(text)
from public, anon, authenticated;
grant execute on function
  public.create_organisation(text),
  public.create_invitation(uuid, text, public.member_role),
  public.preview_invitation(text),
  public.accept_invitation(text)
to authenticated;
grant execute on function public.preview_invitation(text) to anon;
