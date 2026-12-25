-- Identity foundation: who a person is, and which organisations they belong to.
-- No pay data lives here. Payroll tables arrive with the payroll module.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner', 'admin', 'finance', 'employee');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organisation_members (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index organisation_members_user_id_idx on public.organisation_members (user_id);

-- Triggers -----------------------------------------------------------------------------------

create function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger organisations_set_updated_at before update on public.organisations
  for each row execute function private.set_updated_at();

create function private.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Metadata is supplied by the person signing up: display only, never authorisation.
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.create_profile_for_new_user();

-- Access helpers -----------------------------------------------------------------------------
-- Security definer, so policies on organisation_members can query it without recursing.

create function private.has_role(target_organisation uuid, allowed public.member_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organisation_members m
    where m.organisation_id = target_organisation
      and m.user_id = (select auth.uid())
      and m.role = any (allowed)
  );
$$;

create function private.manages_user(target_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members mine
    join public.organisation_members theirs using (organisation_id)
    where mine.user_id = (select auth.uid())
      and mine.role in ('owner', 'admin', 'finance')
      and theirs.user_id = target_user
  );
$$;

revoke all on all functions in schema private from public;
grant execute on function private.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.manages_user(uuid) to authenticated;

-- Row level security -------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;

revoke all on public.profiles, public.organisations, public.organisation_members
  from anon, authenticated;
grant select on public.profiles, public.organisations, public.organisation_members to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant update (name) on public.organisations to authenticated;

create policy "People read their own profile, managers read their workforce"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.manages_user(id));

create policy "People edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members read their organisation"
  on public.organisations for select to authenticated
  using (private.has_role(id, array['owner', 'admin', 'finance', 'employee']::public.member_role[]));

create policy "Owners and admins edit their organisation"
  on public.organisations for update to authenticated
  using (private.has_role(id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(id, array['owner', 'admin']::public.member_role[]));

-- Employees see their own membership only: who else is on the payroll is itself confidential.
create policy "People read their own membership, managers read all"
  on public.organisation_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role(
      organisation_id, array['owner', 'admin', 'finance']::public.member_role[]
    )
  );

-- Memberships have no insert, update or delete grant. They change through functions that check
-- the caller, so nobody can grant themselves a role.

create function public.create_organisation(organisation_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_id uuid;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.organisations (name) values (btrim(organisation_name)) returning id into new_id;
  insert into public.organisation_members (organisation_id, user_id, role)
  values (new_id, caller, 'owner');
  return new_id;
end;
$$;

revoke all on function public.create_organisation(text) from public, anon;
grant execute on function public.create_organisation(text) to authenticated;
