-- Memberships with explicit roles, invitations, onboarding details, wallets and the audit log.
--
-- Everything that changes who can do what goes through a function that checks the caller. Tables
-- have no write grant for it, so a client that skips the app gains nothing.

-- Shapes -------------------------------------------------------------------------------------

create type public.workspace as enum ('employer', 'employee');

create function private.workspace_of(role public.member_role) returns public.workspace
language sql immutable set search_path = ''
as $$
  select case
    when role in ('employee', 'contractor') then 'employee'
    else 'employer'
  end::public.workspace;
$$;

/* A person can work for an organisation and be paid by it, and can do either in several
   organisations. So roles are rows of their own: at most one per workspace per membership. */
create table public.member_roles (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  workspace public.workspace not null generated always as (private.workspace_of(role)) stored,
  granted_at timestamptz not null default now(),
  primary key (organisation_id, user_id, workspace),
  foreign key (organisation_id, user_id)
    references public.organisation_members (organisation_id, user_id) on delete cascade
);
create index member_roles_user_id_idx on public.member_roles (user_id);

insert into public.member_roles (organisation_id, user_id, role)
select organisation_id, user_id, role from public.organisation_members;

alter table public.organisations
  add column legal_name text check (char_length(legal_name) <= 200),
  add column team_size text check (team_size in ('1-10', '11-50', '51-200', '201-1000', '1000+')),
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column industry text check (char_length(industry) <= 80),
  add column website text check (website ~ '^https?://' and char_length(website) <= 200),
  add column onboarding_step text not null default 'profile'
    check (onboarding_step in ('profile', 'payroll', 'team', 'wallet', 'finish')),
  add column onboarded_at timestamptz;

alter table public.profiles
  -- A copy of the sign-in address, kept by triggers, so managers can tell people apart.
  add column email text not null default '',
  add column preferred_name text check (char_length(preferred_name) <= 80),
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column onboarded_at timestamptz;

update public.profiles p set email = coalesce(u.email, '') from auth.users u where u.id = p.id;

create or replace function private.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Metadata is supplied by the person signing up, or by Google: display only, never authorisation.
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(
    new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''
  ), 120));
  return new;
end;
$$;

create function private.copy_changed_email() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.copy_changed_email();

create table public.payroll_settings (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  pay_frequency text not null
    check (pay_frequency in ('weekly', 'fortnightly', 'twice_monthly', 'monthly')),
  -- The one asset CONFPAY supports. See payrollToken in src/blockchain/network.ts.
  payment_asset text not null default 'cUSDCMock' check (payment_asset = 'cUSDCMock'),
  updated_at timestamptz not null default now()
);
create trigger payroll_settings_set_updated_at before update on public.payroll_settings
  for each row execute function private.set_updated_at();

/* The app asks the wallet for a signature before it saves an address, which prevents mistakes. The
   database cannot check that signature, so an address here is a statement by its owner, no more. */
create table public.organisation_wallets (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  address text not null check (address ~ '^0x[0-9a-fA-F]{40}$'),
  updated_at timestamptz not null default now()
);
create trigger organisation_wallets_set_updated_at before update on public.organisation_wallets
  for each row execute function private.set_updated_at();

create table public.personal_wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  address text not null check (address ~ '^0x[0-9a-fA-F]{40}$'),
  updated_at timestamptz not null default now()
);
create trigger personal_wallets_set_updated_at before update on public.personal_wallets
  for each row execute function private.set_updated_at();

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  email text not null
    check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+$' and char_length(email) <= 254),
  role public.member_role not null,
  -- SHA-256 of the token. The token itself is returned once and never stored.
  token_hash text not null unique,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz
);
create index invitations_organisation_id_idx on public.invitations (organisation_id);
create unique index invitations_one_open_per_workspace
  on public.invitations (organisation_id, email, private.workspace_of(role))
  where accepted_at is null and revoked_at is null;

-- No foreign keys: the record outlives the people and organisations it mentions.
create table public.audit_log (
  id bigint generated always as identity primary key,
  organisation_id uuid not null,
  actor_id uuid,
  actor_email text,
  action text not null,
  subject_id uuid,
  subject_email text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_organisation_idx on public.audit_log (organisation_id, id desc);

-- Access helpers -----------------------------------------------------------------------------

create or replace function private.has_role(
  target_organisation uuid, allowed public.member_role[]
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation
      and r.user_id = (select auth.uid())
      and r.role = any (allowed)
  );
$$;

create or replace function private.manages_user(target_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.member_roles mine
    join public.organisation_members theirs using (organisation_id)
    where mine.user_id = (select auth.uid())
      and mine.workspace = 'employer'
      and theirs.user_id = target_user
  );
$$;

/* The whole promotion policy. Owners grant anything. Administrators grant what is below them, so
   none can create another or an owner. Payroll managers add people to pay. */
create function private.may_grant(
  granter uuid, target_organisation uuid, target_role public.member_role
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation
      and r.user_id = granter
      and case r.role
        when 'owner' then true
        when 'admin' then target_role not in ('owner', 'admin')
        when 'payroll_manager' then target_role in ('employee', 'contractor')
        else false
      end
  );
$$;

create function private.hash_token(token text) returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(token, 'UTF8')), 'hex'); $$;

/* The address the caller has proven to own, or null. Read from auth.users rather than the session,
   which can be up to an hour old. */
create function private.verified_email() returns text
language sql stable security definer set search_path = ''
as $$
  select lower(email) from auth.users
  where id = (select auth.uid()) and email_confirmed_at is not null;
$$;

-- Audit --------------------------------------------------------------------------------------
-- Triggers, so a change is recorded however it was made.

/* Copies the addresses in, because someone who was removed can no longer be looked up. */
create function private.name_audit_entry() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select email into new.actor_email from public.profiles where id = new.actor_id;
  select email into new.subject_email from public.profiles where id = new.subject_id;
  return new;
end;
$$;
create trigger audit_log_name_entry before insert on public.audit_log
  for each row execute function private.name_audit_entry();

create function private.audit_member_role() returns trigger
language plpgsql security definer set search_path = ''
as $$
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
$$;
create trigger member_roles_audit after insert or update or delete on public.member_roles
  for each row execute function private.audit_member_role();

create function private.audit_invitation() returns trigger
language plpgsql security definer set search_path = ''
as $$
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
$$;
create trigger invitations_audit after insert or update on public.invitations
  for each row execute function private.audit_invitation();

-- A changed payout address is what payroll fraud looks like, so it is recorded too.
create function private.audit_organisation_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  insert into public.audit_log (organisation_id, actor_id, action, details)
  values (new.organisation_id, (select auth.uid()), 'organisation_wallet.changed',
    jsonb_strip_nulls(jsonb_build_object('from', old.address, 'to', new.address)));
  return null;
end;
$$;
create trigger organisation_wallets_audit after insert or update on public.organisation_wallets
  for each row execute function private.audit_organisation_wallet();

create function private.audit_personal_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  insert into public.audit_log (organisation_id, actor_id, action, subject_id, details)
  select m.organisation_id, (select auth.uid()), 'personal_wallet.changed', new.user_id,
    jsonb_strip_nulls(jsonb_build_object('from', old.address, 'to', new.address))
  from public.organisation_members m where m.user_id = new.user_id;
  return null;
end;
$$;
create trigger personal_wallets_audit after insert or update on public.personal_wallets
  for each row execute function private.audit_personal_wallet();

-- Row level security -------------------------------------------------------------------------

alter table public.member_roles enable row level security;
alter table public.payroll_settings enable row level security;
alter table public.organisation_wallets enable row level security;
alter table public.personal_wallets enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.member_roles, public.payroll_settings, public.organisation_wallets,
  public.personal_wallets, public.invitations, public.audit_log from anon, authenticated;

grant select on public.member_roles, public.payroll_settings, public.organisation_wallets,
  public.personal_wallets, public.audit_log to authenticated;
-- Everything but token_hash.
grant select (id, organisation_id, email, role, invited_by, created_at, expires_at, accepted_at,
  accepted_by, revoked_at) on public.invitations to authenticated;
grant insert, update on public.payroll_settings, public.organisation_wallets,
  public.personal_wallets to authenticated;
grant update (name, legal_name, team_size, country, industry, website, onboarding_step, onboarded_at)
  on public.organisations to authenticated;
grant update (full_name, preferred_name, country, onboarded_at) on public.profiles to authenticated;

-- These policies named the old role list. The role now lives in member_roles.
drop policy "Members read their organisation" on public.organisations;
drop policy "People read their own membership, managers read all" on public.organisation_members;
alter table public.organisation_members drop column role;

create policy "Members read their organisation"
  on public.organisations for select to authenticated
  using (private.has_role(id, enum_range(null::public.member_role)));

create policy "People read their own membership, the employer side reads all"
  on public.organisation_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role(
      organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
    )
  );

create policy "People read their own roles, the employer side reads all"
  on public.member_roles for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role(
      organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
    )
  );

create policy "The employer side reads payroll settings"
  on public.payroll_settings for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));
create policy "Owners and admins add payroll settings"
  on public.payroll_settings for insert to authenticated
  with check (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]));
create policy "Owners and admins edit payroll settings"
  on public.payroll_settings for update to authenticated
  using (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]));

create policy "The employer side reads the organisation wallet"
  on public.organisation_wallets for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));
create policy "Owners and admins add the organisation wallet"
  on public.organisation_wallets for insert to authenticated
  with check (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]));
create policy "Owners and admins change the organisation wallet"
  on public.organisation_wallets for update to authenticated
  using (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(organisation_id, array['owner', 'admin']::public.member_role[]));

create policy "People read their own wallet, managers read their workforce"
  on public.personal_wallets for select to authenticated
  using (user_id = (select auth.uid()) or private.manages_user(user_id));
create policy "People add their own wallet"
  on public.personal_wallets for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "People change their own wallet"
  on public.personal_wallets for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "The employer side reads invitations"
  on public.invitations for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));

create policy "Owners, admins and auditors read the audit log"
  on public.audit_log for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'auditor']::public.member_role[]
  ));

-- Actions ------------------------------------------------------------------------------------
-- Expected refusals raise P0001 with a stable code as the message; the app turns it into words.

create or replace function public.create_organisation(organisation_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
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
$$;

/* Returns the token, once. Inviting an address again replaces its open invitation, which is also how
   a lost link is reissued. */
create function public.create_invitation(
  target_organisation uuid, invitee_email text, invitee_role public.member_role
) returns text
language plpgsql security definer set search_path = ''
as $$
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
$$;

create function public.revoke_invitation(invitation_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

/* Why an invitation cannot be used, or null. It also stops working when whoever sent it may no longer
   grant the role, so removing an administrator removes what they left behind. */
create function private.invitation_problem(invitation public.invitations) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when invitation.id is null then 'invitation_invalid'
    when invitation.accepted_at is not null then 'invitation_used'
    when invitation.revoked_at is not null then 'invitation_invalid'
    when invitation.expires_at <= now() then 'invitation_expired'
    when not private.may_grant(
      invitation.invited_by, invitation.organisation_id, invitation.role
    ) then 'invitation_invalid'
  end;
$$;

/* What the invitation page shows. Knowing the token is the authorisation, so this is open to signed
   out visitors; an unusable invitation reveals nothing but the reason. */
create function public.preview_invitation(invitation_token text)
returns table (problem text, organisation_name text, email text, role public.member_role)
language plpgsql stable security definer set search_path = ''
as $$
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
$$;

create function public.accept_invitation(invitation_token text)
returns table (organisation_id uuid, workspace public.workspace)
language plpgsql security definer set search_path = ''
as $$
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
$$;

/* Changes a role within its workspace. The caller must be allowed to grant both the old role and the
   new one, so nobody can promote themselves or demote someone above them. */
create function public.change_member_role(
  target_organisation uuid, target_user uuid, new_role public.member_role
) returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

create function private.has_other_owner(target_organisation uuid, target_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation and r.role = 'owner' and r.user_id <> target_user
  );
$$;

/* Removes one role, and the membership with the last of them. */
create function public.remove_member_role(
  target_organisation uuid, target_user uuid, target_workspace public.workspace
) returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- Function grants ----------------------------------------------------------------------------
-- Postgres lets everyone execute a new function, and Supabase adds explicit grants. Undo both.

revoke all on all functions in schema private from public;
grant execute on function private.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.manages_user(uuid) to authenticated;

revoke all on function
  public.create_organisation(text),
  public.create_invitation(uuid, text, public.member_role),
  public.revoke_invitation(uuid),
  public.preview_invitation(text),
  public.accept_invitation(text),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member_role(uuid, uuid, public.workspace)
from public, anon, authenticated;
grant execute on function
  public.create_organisation(text),
  public.create_invitation(uuid, text, public.member_role),
  public.revoke_invitation(uuid),
  public.preview_invitation(text),
  public.accept_invitation(text),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member_role(uuid, uuid, public.workspace)
to authenticated;
grant execute on function public.preview_invitation(text) to anon;
