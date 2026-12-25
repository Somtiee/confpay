-- Wallets become the way people sign in. Email is optional contact information.
--
-- The database cannot check a wallet signature, so the app's server does that and then calls the
-- functions at the end of this file with the secret key. Nobody else can call them.
--
-- See docs/AUTHENTICATION.md, including how to undo this migration.

-- Wallets ------------------------------------------------------------------------------------

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  address text not null check (address ~ '^0x[0-9a-fA-F]{40}$'),
  -- Where a smart contract wallet was checked. An ordinary wallet has the same owner on every chain.
  chain_id integer not null default 97,
  kind text check (kind in ('externally_owned', 'smart_contract')),
  -- "pending" is an operator's note that an address may take over an older account. It grants
  -- nothing until that address signs in.
  status text not null default 'verified' check (status in ('pending', 'verified', 'removed')),
  verified_at timestamptz,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'verified' or (verified_at is not null and kind is not null)),
  check (not is_primary or status = 'verified')
);
-- One account per wallet. A removed wallet can be used again, by whoever can sign with it.
create unique index wallets_one_account_per_address on public.wallets (lower(address))
  where status <> 'removed';
create unique index wallets_one_primary_per_user on public.wallets (user_id) where is_primary;
create index wallets_user_id_idx on public.wallets (user_id);
create trigger wallets_set_updated_at before update on public.wallets
  for each row execute function private.set_updated_at();

/* Which wallet opened which session. Supabase issues the session itself; without a row here it
   opens nothing, so signing in to Supabase some other way leads nowhere. */
create table public.wallet_sessions (
  session_id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  wallet_id uuid not null references public.wallets (id) on delete cascade,
  signed_in_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  revoked_at timestamptz
);
create index wallet_sessions_user_id_idx on public.wallet_sessions (user_id);
create index wallet_sessions_wallet_id_idx on public.wallet_sessions (wallet_id);

/* Messages waiting for a signature. Each nonce works once. */
create table public.wallet_challenges (
  id uuid primary key default gen_random_uuid(),
  nonce text not null unique check (nonce ~ '^[0-9a-zA-Z]{32,}$'),
  purpose text not null check (purpose in ('sign_in', 'link_wallet', 'treasury', 'payment')),
  address text not null check (address ~ '^0x[0-9a-fA-F]{40}$'),
  user_id uuid references public.profiles (id) on delete cascade,
  -- The organisation or payment request the signature is about.
  subject_id uuid,
  -- A keyed hash of the visitor's IP address, to limit how many one visitor can ask for.
  requester text not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  consumed_at timestamptz
);
create index wallet_challenges_requester_idx on public.wallet_challenges (requester, issued_at);

/* The signed-in person, or null. Every policy and function asks this instead of auth.uid(). */
create function private.current_user_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.user_id
  from public.wallet_sessions s join public.wallets w on w.id = s.wallet_id
  where s.session_id = ((select auth.jwt()) ->> 'session_id')::uuid
    and s.user_id = (select auth.uid())
    and s.revoked_at is null and s.expires_at > now()
    and w.status = 'verified';
$$;

/* Changing wallets needs a recent signature, so a browser left open cannot hand over an account. */
create function private.signed_in_recently(target_session uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.wallet_sessions
    where session_id = target_session and revoked_at is null and expires_at > now()
      and signed_in_at > now() - interval '15 minutes'
  );
$$;

-- Email becomes optional ---------------------------------------------------------------------

/* Supabase requires an address for every account, so wallet accounts have a placeholder there. */
create function private.contact_email(address text) returns text
language sql immutable set search_path = ''
as $$ select case when address not like '%@wallet.invalid' then nullif(address, '') end; $$;

alter table public.profiles alter column email drop not null, alter column email drop default;
update public.profiles p set email = case
  when u.email_confirmed_at is not null then private.contact_email(u.email)
end from auth.users u where u.id = p.id;

create or replace function private.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (
    new.id, case when new.email_confirmed_at is not null then private.contact_email(new.email) end
  );
  return new;
end;
$$;

-- Supabase changes the address only once its owner has confirmed it.
create or replace function private.copy_changed_email() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = private.contact_email(new.email) where id = new.id;
  return new;
end;
$$;

-- Organisations ------------------------------------------------------------------------------

alter table public.organisations
  add column terms_version text,
  add column terms_accepted_at timestamptz,
  add column terms_accepted_by uuid references public.profiles (id) on delete set null;

-- The wallet someone joined with: what their employer knows them by. Their other wallets stay
-- private, because linking them is information too.
alter table public.organisation_members
  add column wallet_address text check (wallet_address ~ '^0x[0-9a-fA-F]{40}$');

-- Invitations name a wallet. The address is the lock, so the link no longer has to be a secret.
alter table public.invitations add column wallet_address text
  check (wallet_address ~ '^0x[0-9a-fA-F]{40}$');
-- Invitations by email cannot be accepted any more. They stay on record.
update public.invitations set revoked_at = now() where accepted_at is null and revoked_at is null;
drop index public.invitations_one_open_per_workspace;
drop function public.create_invitation(uuid, text, public.member_role);
drop function public.preview_invitation(text);
drop function public.accept_invitation(text);
drop function public.create_organisation(text);
alter table public.invitations
  alter column email drop not null,
  drop column token_hash,
  add check (email is not null or wallet_address is not null);
create unique index invitations_one_open_per_workspace
  on public.invitations (organisation_id, lower(wallet_address), private.workspace_of(role))
  where accepted_at is null and revoked_at is null;

-- The wallets around a payment ---------------------------------------------------------------
-- Four separate things: the wallet someone signs in with (wallets), the one they are paid to
-- (personal_wallets), the one the organisation pays from (treasury_wallets), and the ones allowed
-- to send a payment off (payment_executors). None follows from another.

comment on table public.personal_wallets is 'Where someone is paid. Theirs to choose, among wallets they have verified.';

alter table public.organisation_wallets rename to treasury_wallets;
alter table public.treasury_wallets
  add column kind text check (kind in ('externally_owned', 'smart_contract')),
  add column chain_id integer not null default 97,
  -- Null for an address saved before the database could tell whether it was verified.
  add column verified_at timestamptz,
  add column verified_by uuid references public.profiles (id) on delete set null;

create table public.payment_policies (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  required_approvals integer not null default 1 check (required_approvals between 1 and 5),
  requester_may_approve boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger payment_policies_set_updated_at before update on public.payment_policies
  for each row execute function private.set_updated_at();
insert into public.payment_policies (organisation_id) select id from public.organisations;

create table public.payment_executors (
  organisation_id uuid not null,
  user_id uuid not null,
  address text not null check (address ~ '^0x[0-9a-fA-F]{40}$'),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (organisation_id, user_id),
  foreign key (organisation_id, user_id)
    references public.organisation_members (organisation_id, user_id) on delete cascade
);

/* What is approved and authorised is a hash of the exact payment list, so a list that changes
   afterwards no longer matches. Amounts are not stored here. */
create table public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  reference text not null check (char_length(btrim(reference)) between 1 and 120),
  contents_hash text not null check (contents_hash ~ '^0x[0-9a-f]{64}$'),
  payee_count integer not null check (payee_count between 1 and 10000),
  treasury_address text not null,
  required_approvals integer not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'authorised', 'rejected', 'cancelled')),
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index payment_requests_organisation_idx
  on public.payment_requests (organisation_id, created_at desc);

create table public.payment_decisions (
  request_id uuid not null references public.payment_requests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  approved boolean not null,
  decided_at timestamptz not null default now(),
  primary key (request_id, user_id)
);

/* The executor's signature over one approved request. One per request, so it cannot be used twice. */
create table public.payment_authorisations (
  request_id uuid primary key references public.payment_requests (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  address text not null,
  nonce text not null unique,
  signature text not null,
  authorised_at timestamptz not null default now()
);

-- Who is asking ------------------------------------------------------------------------------
-- The same rules as before, with private.current_user_id() in place of auth.uid().

create or replace function private.has_role(
  target_organisation uuid, allowed public.member_role[]
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles r
    where r.organisation_id = target_organisation
      and r.user_id = (select private.current_user_id())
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
    where mine.user_id = (select private.current_user_id())
      and mine.workspace = 'employer'
      and theirs.user_id = target_user
  );
$$;

alter policy "People read their own profile, managers read their workforce" on public.profiles
  using (id = (select private.current_user_id()) or private.manages_user(id));
alter policy "People edit their own profile" on public.profiles
  using (id = (select private.current_user_id()))
  with check (id = (select private.current_user_id()));
alter policy "People read their own membership, the employer side reads all"
  on public.organisation_members
  using (
    user_id = (select private.current_user_id())
    or private.has_role(
      organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
    )
  );
alter policy "People read their own roles, the employer side reads all" on public.member_roles
  using (
    user_id = (select private.current_user_id())
    or private.has_role(
      organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
    )
  );
alter policy "People read their own wallet, managers read their workforce" on public.personal_wallets
  using (user_id = (select private.current_user_id()) or private.manages_user(user_id));

-- These addresses now have to be verified, so only the functions below write them.
drop policy "People add their own wallet" on public.personal_wallets;
drop policy "People change their own wallet" on public.personal_wallets;
drop policy "Owners and admins add the organisation wallet" on public.treasury_wallets;
drop policy "Owners and admins change the organisation wallet" on public.treasury_wallets;
revoke insert, update on public.personal_wallets, public.treasury_wallets from authenticated;

-- Row level security for the new tables ------------------------------------------------------

alter table public.wallets enable row level security;
alter table public.wallet_sessions enable row level security;
alter table public.wallet_challenges enable row level security;
alter table public.payment_policies enable row level security;
alter table public.payment_executors enable row level security;
alter table public.payment_requests enable row level security;
alter table public.payment_decisions enable row level security;
alter table public.payment_authorisations enable row level security;

revoke all on public.wallets, public.wallet_sessions, public.wallet_challenges,
  public.payment_policies, public.payment_executors, public.payment_requests,
  public.payment_decisions, public.payment_authorisations from anon, authenticated;
-- wallet_challenges stays closed: only the server reads nonces.
grant select on public.wallets, public.wallet_sessions, public.payment_policies,
  public.payment_executors, public.payment_requests, public.payment_decisions to authenticated;
grant select (request_id, user_id, address, authorised_at)
  on public.payment_authorisations to authenticated;
grant select (wallet_address) on public.invitations to authenticated;

create policy "People read their own wallets"
  on public.wallets for select to authenticated
  using (user_id = (select private.current_user_id()));
create policy "People read their own sessions"
  on public.wallet_sessions for select to authenticated
  using (user_id = (select private.current_user_id()));

create policy "The employer side reads the payment policy"
  on public.payment_policies for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));
create policy "The employer side reads who may authorise payments"
  on public.payment_executors for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));
create policy "The employer side reads payment requests"
  on public.payment_requests for select to authenticated
  using (private.has_role(
    organisation_id, array['owner', 'admin', 'payroll_manager', 'auditor']::public.member_role[]
  ));
-- Whoever may read a request may read what was decided about it.
create policy "The employer side reads payment decisions"
  on public.payment_decisions for select to authenticated
  using (exists (select 1 from public.payment_requests r where r.id = request_id));
create policy "The employer side reads payment authorisations"
  on public.payment_authorisations for select to authenticated
  using (exists (select 1 from public.payment_requests r where r.id = request_id));

-- Audit --------------------------------------------------------------------------------------

alter table public.audit_log add column actor_label text, add column subject_label text;

/* How the organisation knows someone: their name, or the wallet they joined with. */
create function private.member_label(target_organisation uuid, target_user uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    nullif(p.full_name, ''), left(m.wallet_address, 6) || '…' || right(m.wallet_address, 4)
  )
  from public.profiles p
  left join public.organisation_members m
    on m.user_id = p.id and m.organisation_id = target_organisation
  where p.id = target_user;
$$;

create or replace function private.name_audit_entry() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.actor_label := private.member_label(new.organisation_id, new.actor_id);
  new.subject_label := private.member_label(new.organisation_id, new.subject_id);
  return new;
end;
$$;

create function private.record(
  target_organisation uuid, event text, event_details jsonb default '{}', subject uuid default null,
  actor uuid default private.current_user_id()
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (organisation_id, actor_id, action, subject_id, details)
  values (target_organisation, actor, event, subject, jsonb_strip_nulls(event_details));
$$;

create or replace function private.audit_member_role() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.role = new.role then return null; end if;
  perform private.record(
    coalesce(new.organisation_id, old.organisation_id),
    case tg_op when 'INSERT' then 'role.granted' when 'UPDATE' then 'role.changed'
      else 'role.removed' end,
    jsonb_build_object('from', old.role, 'to', new.role),
    coalesce(new.user_id, old.user_id)
  );
  return null;
end;
$$;

create or replace function private.audit_invitation() returns trigger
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
    perform private.record(new.organisation_id, event,
      jsonb_build_object('email', new.email, 'wallet', new.wallet_address, 'role', new.role),
      new.accepted_by);
  end if;
  return null;
end;
$$;

-- The server saves treasuries, so the person who did it is in the row rather than the session.
create or replace function private.audit_organisation_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  perform private.record(new.organisation_id, 'organisation_wallet.changed',
    jsonb_build_object('from', old.address, 'to', new.address), null, new.verified_by);
  return null;
end;
$$;

create or replace function private.audit_personal_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.address = new.address then return null; end if;
  perform private.record(m.organisation_id, 'personal_wallet.changed',
    jsonb_build_object('from', old.address, 'to', new.address), new.user_id)
  from public.organisation_members m where m.user_id = new.user_id;
  return null;
end;
$$;

/* A new way into an account that runs payroll concerns the organisation. Which wallet it is does
   not, so the address is left out. */
create function private.audit_sign_in_wallet() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status then return null; end if;
  if new.status = 'pending' then return null; end if;
  perform private.record(r.organisation_id,
    case new.status when 'verified' then 'sign_in_wallet.added' else 'sign_in_wallet.removed' end,
    '{}', null, new.user_id)
  from public.member_roles r where r.user_id = new.user_id and r.workspace = 'employer';
  return null;
end;
$$;
create trigger wallets_audit after insert or update on public.wallets
  for each row execute function private.audit_sign_in_wallet();

create function private.audit_payment_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status then return null; end if;
  -- Authorising is recorded with the person who signed, in authorise_payment.
  if new.status <> 'authorised' then
    perform private.record(new.organisation_id,
      'payment.' || case new.status when 'pending' then 'requested' else new.status end,
      jsonb_build_object('reference', new.reference));
  end if;
  return null;
end;
$$;
create trigger payment_requests_audit after insert or update on public.payment_requests
  for each row execute function private.audit_payment_request();

-- Actions for signed-in people ---------------------------------------------------------------
-- Expected refusals raise P0001 with a stable code as the message; the app turns it into words.

create function private.require_user() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  caller uuid := private.current_user_id();
begin
  if caller is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  return caller;
end;
$$;

/* Whether someone has verified an address, now. */
create function private.owns_wallet(target_user uuid, target_address text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.wallets
    where user_id = target_user and lower(address) = lower(target_address) and status = 'verified'
  );
$$;

create function public.end_wallet_sessions(everywhere boolean) returns void
language sql security definer set search_path = ''
as $$
  update public.wallet_sessions set revoked_at = now()
  where user_id = private.current_user_id() and revoked_at is null
    and (everywhere or session_id = ((select auth.jwt()) ->> 'session_id')::uuid);
$$;

create function public.set_primary_wallet(target_wallet uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if not exists (
    select 1 from public.wallets where id = target_wallet and user_id = caller and status = 'verified'
  ) then
    raise exception 'not_allowed';
  end if;
  update public.wallets set is_primary = false where user_id = caller and is_primary;
  update public.wallets set is_primary = true where id = target_wallet;
end;
$$;

/* The wallet someone signed in with stays, so they always keep one they have just used. */
create function public.remove_wallet(target_wallet uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  this_session uuid := ((select auth.jwt()) ->> 'session_id')::uuid;
  wallet public.wallets;
begin
  select * into wallet from public.wallets
  where id = target_wallet and user_id = caller and status = 'verified' for update;
  if not found then raise exception 'not_allowed'; end if;
  if not private.signed_in_recently(this_session) then raise exception 'sign_in_again'; end if;
  if exists (
    select 1 from public.wallet_sessions where session_id = this_session and wallet_id = wallet.id
  ) then
    raise exception 'wallet_in_session';
  end if;
  if exists (
    select 1 from public.personal_wallets
    where user_id = caller and lower(address) = lower(wallet.address)
  ) then
    raise exception 'wallet_receives_pay';
  end if;

  update public.wallets set status = 'removed', is_primary = false where id = wallet.id;
  update public.wallet_sessions set revoked_at = now()
  where wallet_id = wallet.id and revoked_at is null;
  if wallet.is_primary then
    update public.wallets w set is_primary = true
    from public.wallet_sessions s where s.session_id = this_session and w.id = s.wallet_id;
  end if;
end;
$$;

/* Chooses where someone is paid, among wallets they have verified. */
create function public.set_payout_wallet(target_wallet uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  chosen text;
begin
  select address into chosen from public.wallets
  where id = target_wallet and user_id = caller and status = 'verified';
  if chosen is null then raise exception 'not_allowed'; end if;
  insert into public.personal_wallets (user_id, address) values (caller, chosen)
  on conflict (user_id) do update set address = excluded.address;
end;
$$;

create function public.create_organisation(organisation_name text, accepted_terms text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  signer text;
  new_id uuid;
begin
  if coalesce(btrim(accepted_terms), '') = '' then raise exception 'terms_not_accepted'; end if;
  select w.address into signer
  from public.wallet_sessions s join public.wallets w on w.id = s.wallet_id
  where s.session_id = ((select auth.jwt()) ->> 'session_id')::uuid;

  insert into public.organisations (name, terms_version, terms_accepted_at, terms_accepted_by)
  values (btrim(organisation_name), accepted_terms, now(), caller) returning id into new_id;
  insert into public.payment_policies (organisation_id) values (new_id);
  insert into public.organisation_members (organisation_id, user_id, wallet_address)
  values (new_id, caller, signer);
  insert into public.member_roles (organisation_id, user_id, role) values (new_id, caller, 'owner');
  return new_id;
end;
$$;

/* Inviting a wallet again replaces its open invitation. */
create function public.create_invitation(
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

/* What the invitation page shows to whoever has the link. Only the invited wallet can accept. */
create function public.preview_invitation(invitation_id uuid)
returns table (
  problem text, organisation_name text, wallet_address text, role public.member_role
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  invitation public.invitations;
begin
  select * into invitation from public.invitations i where i.id = invitation_id;
  problem := private.invitation_problem(invitation);
  if problem is null then
    select o.name into organisation_name from public.organisations o
    where o.id = invitation.organisation_id;
    wallet_address := invitation.wallet_address;
    role := invitation.role;
  end if;
  return next;
end;
$$;

/* Invitations for the caller's own wallets, so nobody depends on finding the link. */
create function public.my_invitations()
returns table (id uuid, organisation_name text, role public.member_role)
language sql stable security definer set search_path = ''
as $$
  select i.id, o.name, i.role
  from public.invitations i join public.organisations o on o.id = i.organisation_id
  where private.owns_wallet(private.current_user_id(), i.wallet_address)
    and private.invitation_problem(i) is null
  order by i.created_at desc;
$$;

create function public.accept_invitation(invitation_id uuid)
returns table (organisation_id uuid, workspace public.workspace)
language plpgsql security definer set search_path = ''
as $$
-- "organisation_id" is both a result column and a table column here.
#variable_conflict use_column
declare
  caller uuid := private.require_user();
  invitation public.invitations;
  problem text;
begin
  -- The lock makes a second, simultaneous attempt wait and then find the invitation used.
  select * into invitation from public.invitations i where i.id = invitation_id for update;
  problem := private.invitation_problem(invitation);
  if problem is not null then raise exception '%', problem; end if;
  if not private.owns_wallet(caller, invitation.wallet_address) then
    raise exception 'invitation_wrong_wallet';
  end if;

  insert into public.organisation_members (organisation_id, user_id, wallet_address)
  values (invitation.organisation_id, caller, invitation.wallet_address) on conflict do nothing;
  insert into public.member_roles (organisation_id, user_id, role)
  values (invitation.organisation_id, caller, invitation.role) on conflict do nothing;
  -- An invitation adds someone. It never changes a role they already have.
  if not found then raise exception 'already_member'; end if;

  update public.invitations set accepted_at = now(), accepted_by = caller where id = invitation.id;
  return query select invitation.organisation_id, private.workspace_of(invitation.role);
end;
$$;

create or replace function public.revoke_invitation(invitation_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  invitation public.invitations;
begin
  select * into invitation from public.invitations where id = invitation_id for update;
  if not found or not private.may_grant(caller, invitation.organisation_id, invitation.role) then
    raise exception 'not_allowed';
  end if;
  if invitation.accepted_at is not null then raise exception 'invitation_used'; end if;
  update public.invitations set revoked_at = now() where id = invitation_id and revoked_at is null;
end;
$$;

create or replace function public.change_member_role(
  target_organisation uuid, target_user uuid, new_role public.member_role
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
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

create or replace function public.remove_member_role(
  target_organisation uuid, target_user uuid, target_workspace public.workspace
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  old_role public.member_role;
begin
  perform 1 from public.organisations where id = target_organisation for update;
  select r.role into old_role from public.member_roles r
  where r.organisation_id = target_organisation and r.user_id = target_user
    and r.workspace = target_workspace;
  if old_role is null or not private.may_grant(caller, target_organisation, old_role) then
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

-- Payment control ----------------------------------------------------------------------------

/* What approval takes. Owners only: an administrator who approves payments must not be able to
   lower the bar for them. */
create function public.set_payment_policy(
  target_organisation uuid, approvals integer, requester_approves boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_user();
  if not private.has_role(target_organisation, array['owner']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  insert into public.payment_policies (organisation_id, required_approvals, requester_may_approve)
  values (target_organisation, approvals, requester_approves)
  on conflict (organisation_id) do update set
    required_approvals = excluded.required_approvals,
    requester_may_approve = excluded.requester_may_approve;
  perform private.record(target_organisation, 'payment_policy.changed', jsonb_build_object(
    'approvals', approvals::text, 'requester_approves', requester_approves::text
  ));
end;
$$;

/* Lets a colleague's wallet authorise approved payments, or stops it. The wallet is the one they
   joined with. */
create function public.set_payment_executor(
  target_organisation uuid, target_user uuid, allowed boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  executor text;
begin
  if not private.has_role(target_organisation, array['owner']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  if not allowed then
    delete from public.payment_executors
    where organisation_id = target_organisation and user_id = target_user;
    if not found then return; end if;
  else
    select m.wallet_address into executor from public.organisation_members m
    join public.member_roles r using (organisation_id, user_id)
    where m.organisation_id = target_organisation and m.user_id = target_user
      and r.role in ('owner', 'admin', 'payroll_manager');
    if not found then raise exception 'not_allowed'; end if;
    if executor is null or not private.owns_wallet(target_user, executor) then
      raise exception 'executor_wallet_unverified';
    end if;
    insert into public.payment_executors (organisation_id, user_id, address, granted_by)
    values (target_organisation, target_user, executor, caller) on conflict do nothing;
    if not found then return; end if;
  end if;
  perform private.record(target_organisation,
    case when allowed then 'payment_executor.granted' else 'payment_executor.removed' end,
    '{}', target_user);
end;
$$;

create function public.request_payment(
  target_organisation uuid, payment_reference text, payment_hash text, payees integer
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  treasury text;
  new_id uuid;
begin
  if not private.has_role(
    target_organisation, array['owner', 'admin', 'payroll_manager']::public.member_role[]
  ) then
    raise exception 'not_allowed';
  end if;
  select address into treasury from public.treasury_wallets
  where organisation_id = target_organisation and verified_at is not null;
  if treasury is null then raise exception 'treasury_unverified'; end if;

  insert into public.payment_requests (
    organisation_id, reference, contents_hash, payee_count, treasury_address, required_approvals,
    requested_by
  )
  select target_organisation, btrim(payment_reference), payment_hash, payees, treasury,
    p.required_approvals, caller
  from public.payment_policies p where p.organisation_id = target_organisation
  returning id into new_id;
  return new_id;
end;
$$;

/* Whether a request has the approvals it needs, counted afresh: only from people who may still
   approve, and against the stricter of the policy then and the policy now. */
create function private.has_enough_approvals(request public.payment_requests) returns boolean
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

create function public.decide_payment(target_request uuid, approve boolean) returns text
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

create function public.cancel_payment(target_request uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  request public.payment_requests;
begin
  select * into request from public.payment_requests where id = target_request for update;
  -- Someone who has lost their role may no longer touch the request they made.
  if not found or not (
    private.has_role(request.organisation_id, array['owner', 'admin']::public.member_role[])
    or (request.requested_by = caller and private.has_role(
      request.organisation_id, array['payroll_manager']::public.member_role[]
    ))
  ) then
    raise exception 'not_allowed';
  end if;
  if request.status not in ('pending', 'approved') then raise exception 'payment_decided'; end if;
  update public.payment_requests set status = 'cancelled' where id = request.id;
end;
$$;

-- Actions for the server ---------------------------------------------------------------------
-- Called with the secret key, after checking a signature. Each still checks what the person may do.

create function public.issue_wallet_challenge(
  challenge_nonce text, challenge_purpose text, wallet_address text, visitor text,
  target_user uuid default null, target_subject uuid default null
) returns table (id uuid, issued_at timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from public.wallet_challenges c where c.expires_at < now() - interval '1 day';
  if (
    select count(*) from public.wallet_challenges c
    where c.requester = visitor and c.issued_at > now() - interval '5 minutes'
  ) >= 30 then
    raise exception 'too_many_challenges';
  end if;
  return query insert into public.wallet_challenges
    (nonce, purpose, address, requester, user_id, subject_id)
  values (
    challenge_nonce, challenge_purpose, wallet_address, visitor, target_user, target_subject
  )
  returning id, issued_at, expires_at;
end;
$$;

/* Uses up a nonce. The update is atomic, so of two attempts at once only one succeeds. */
create function public.consume_wallet_challenge(challenge_id uuid, challenge_purpose text)
returns setof public.wallet_challenges
language plpgsql security definer set search_path = ''
as $$
declare
  challenge public.wallet_challenges;
begin
  update public.wallet_challenges set consumed_at = now()
  where id = challenge_id and purpose = challenge_purpose
    and consumed_at is null and expires_at > now()
  returning * into challenge;
  if found then return next challenge; return; end if;

  select * into challenge from public.wallet_challenges where id = challenge_id;
  if challenge.consumed_at is not null then raise exception 'challenge_used'; end if;
  if challenge.expires_at <= now() then raise exception 'challenge_expired'; end if;
  raise exception 'challenge_invalid';
end;
$$;

/* The account a wallet belongs to, or null when it is new here. */
create function public.wallet_account(wallet_address text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select user_id from public.wallets
  where lower(address) = lower(wallet_address) and status <> 'removed';
$$;

/* Records that a wallet has signed, giving it to `target_user` if it is new. The unique index
   settles a race: the loser gets wallet_taken. */
create function public.verify_wallet(
  target_user uuid, wallet_address text, wallet_kind text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  wallet public.wallets;
  first boolean := not exists (
    select 1 from public.wallets where user_id = target_user and is_primary
  );
begin
  insert into public.wallets (user_id, address, kind, verified_at, is_primary)
  values (target_user, wallet_address, wallet_kind, now(), first)
  on conflict (lower(address)) where status <> 'removed' do nothing returning * into wallet;
  if found then return wallet.id; end if;

  select * into wallet from public.wallets
  where lower(address) = lower(wallet_address) and status <> 'removed' for update;
  if wallet.user_id is distinct from target_user then raise exception 'wallet_taken'; end if;
  update public.wallets set status = 'verified', kind = wallet_kind, verified_at = now(),
    is_primary = is_primary or first
  where id = wallet.id;
  return wallet.id;
end;
$$;

/* Ties a new Supabase session to the wallet that signed for it. */
create function public.start_wallet_session(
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

/* Adds another way to sign in to an account. */
create function public.link_wallet(
  target_user uuid, target_session uuid, wallet_address text, wallet_kind text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.signed_in_recently(target_session) then raise exception 'sign_in_again'; end if;
  if private.owns_wallet(target_user, wallet_address) then raise exception 'wallet_linked'; end if;
  perform public.verify_wallet(target_user, wallet_address, wallet_kind);
end;
$$;

create function public.save_treasury_wallet(
  target_user uuid, target_organisation uuid, wallet_address text, wallet_kind text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.member_roles where organisation_id = target_organisation
      and user_id = target_user and role in ('owner', 'admin')
  ) then
    raise exception 'not_allowed';
  end if;
  insert into public.treasury_wallets (organisation_id, address, kind, verified_at, verified_by)
  values (target_organisation, wallet_address, wallet_kind, now(), target_user)
  on conflict (organisation_id) do update set address = excluded.address, kind = excluded.kind,
    verified_at = excluded.verified_at, verified_by = excluded.verified_by;
end;
$$;

/* Records an executor's signature for an approved request. Nothing may be sent without it. */
create function public.authorise_payment(
  target_user uuid, target_request uuid, wallet_address text, signed_nonce text, signed text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  request public.payment_requests;
begin
  select * into request from public.payment_requests where id = target_request for update;
  if not found or not private.owns_wallet(target_user, wallet_address) or not exists (
    select 1 from public.payment_executors e
    join public.member_roles r using (organisation_id, user_id)
    where e.organisation_id = request.organisation_id and e.user_id = target_user
      and lower(e.address) = lower(wallet_address)
      and r.role in ('owner', 'admin', 'payroll_manager')
  ) then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'approved' then raise exception 'payment_not_approved'; end if;
  if request.expires_at <= now() then raise exception 'payment_expired'; end if;
  if not private.has_enough_approvals(request) then raise exception 'payment_not_approved'; end if;
  if not exists (
    select 1 from public.treasury_wallets t where t.organisation_id = request.organisation_id
      and t.address = request.treasury_address and t.verified_at is not null
  ) then
    raise exception 'treasury_changed';
  end if;

  insert into public.payment_authorisations (request_id, user_id, address, nonce, signature)
  values (request.id, target_user, wallet_address, signed_nonce, signed);
  update public.payment_requests set status = 'authorised' where id = request.id;
  perform private.record(request.organisation_id, 'payment.authorised',
    jsonb_build_object('reference', request.reference), null, target_user);
end;
$$;

/* For an operator, in the SQL editor: lets a wallet take over an account from before wallets, once
   it signs in. Check first, outside the app, that the wallet belongs to that person.
   select private.assign_wallet_to_account('person@example.com', '0x…'); */
create function private.assign_wallet_to_account(account_email text, wallet_address text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
begin
  select id into target from auth.users
  where lower(email) = lower(btrim(account_email)) and email_confirmed_at is not null;
  if target is null then raise exception 'No account has confirmed that email address'; end if;
  insert into public.wallets (user_id, address, status) values (target, wallet_address, 'pending');
  update public.organisation_members m set wallet_address = $2
  where m.user_id = target and m.wallet_address is null;
end;
$$;

drop function private.verified_email();
drop function private.hash_token(text);

-- Function grants ----------------------------------------------------------------------------
-- Postgres lets everyone execute a new function, and Supabase adds explicit grants. Undo both.

revoke all on all functions in schema private from public;
grant execute on function private.current_user_id() to authenticated;
grant execute on function private.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.manages_user(uuid) to authenticated;

revoke all on function
  public.preview_invitation(uuid),
  public.end_wallet_sessions(boolean),
  public.set_primary_wallet(uuid),
  public.remove_wallet(uuid),
  public.set_payout_wallet(uuid),
  public.create_organisation(text, text),
  public.create_invitation(uuid, text, public.member_role),
  public.revoke_invitation(uuid),
  public.my_invitations(),
  public.accept_invitation(uuid),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member_role(uuid, uuid, public.workspace),
  public.set_payment_policy(uuid, integer, boolean),
  public.set_payment_executor(uuid, uuid, boolean),
  public.request_payment(uuid, text, text, integer),
  public.decide_payment(uuid, boolean),
  public.cancel_payment(uuid),
  public.issue_wallet_challenge(text, text, text, text, uuid, uuid),
  public.consume_wallet_challenge(uuid, text),
  public.wallet_account(text),
  public.verify_wallet(uuid, text, text),
  public.start_wallet_session(uuid, uuid, text),
  public.link_wallet(uuid, uuid, text, text),
  public.save_treasury_wallet(uuid, uuid, text, text),
  public.authorise_payment(uuid, uuid, text, text, text)
from public, anon, authenticated;
grant execute on function public.preview_invitation(uuid) to anon, authenticated;
grant execute on function
  public.end_wallet_sessions(boolean),
  public.set_primary_wallet(uuid),
  public.remove_wallet(uuid),
  public.set_payout_wallet(uuid),
  public.create_organisation(text, text),
  public.create_invitation(uuid, text, public.member_role),
  public.revoke_invitation(uuid),
  public.my_invitations(),
  public.accept_invitation(uuid),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member_role(uuid, uuid, public.workspace),
  public.set_payment_policy(uuid, integer, boolean),
  public.set_payment_executor(uuid, uuid, boolean),
  public.request_payment(uuid, text, text, integer),
  public.decide_payment(uuid, boolean),
  public.cancel_payment(uuid)
to authenticated;
grant execute on function
  public.issue_wallet_challenge(text, text, text, text, uuid, uuid),
  public.consume_wallet_challenge(uuid, text),
  public.wallet_account(text),
  public.verify_wallet(uuid, text, text),
  public.start_wallet_session(uuid, uuid, text),
  public.link_wallet(uuid, uuid, text, text),
  public.save_treasury_wallet(uuid, uuid, text, text),
  public.authorise_payment(uuid, uuid, text, text, text)
to service_role;
