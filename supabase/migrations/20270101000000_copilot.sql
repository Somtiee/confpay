-- The AI Payout Copilot: whether an organisation lets an AI help, what was asked of it, what it did,
-- and the drafts it proposed. Nothing in here can approve, sign or pay: a draft becomes a pay run
-- only through the payroll functions that already exist, called by a person who confirmed it.
--
-- Old code works with this migration, so it can be run before the site is updated.

begin;

-- Whether what someone types, and counts of findings, may go to an outside AI provider. An
-- organisation without a row has not decided, which means no.
create table public.copilot_settings (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  ai_enabled boolean not null default false,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now()
);

create table public.copilot_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null,
  -- "model" asked an AI. "checks" ran CONFPAY's own checks, without one.
  answered_by text not null check (answered_by in ('model', 'checks')),
  provider text check (length(provider) <= 40),
  model text check (length(model) <= 80),
  status text not null default 'running'
    check (status in ('running', 'answered', 'failed', 'stopped')),
  failure text check (length(failure) <= 40),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index copilot_requests_user_idx on public.copilot_requests (user_id, started_at desc);
create index copilot_requests_organisation_idx
  on public.copilot_requests (organisation_id, started_at desc);
create index copilot_requests_conversation_idx on public.copilot_requests (conversation_id);

-- What was said, encrypted by the server. Only whoever said it can ask for it, and it does not stay.
create table public.copilot_messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.copilot_requests (id) on delete cascade,
  author text not null check (author in ('you', 'copilot')),
  sealed text not null check (length(sealed) between 20 and 60000),
  created_at timestamptz not null default now()
);
create index copilot_messages_request_idx on public.copilot_messages (request_id);

-- Every tool it used and what came of it: counts and the names of runs, never an amount or a person.
create table public.copilot_actions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.copilot_requests (id) on delete cascade,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tool text not null check (tool ~ '^[a-z_]{3,40}$'),
  outcome text not null check (outcome in (
    'done', 'refused', 'failed', 'proposed', 'confirming', 'confirmed', 'discarded', 'expired'
  )),
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and length(details::text) <= 2000),
  run_id uuid references public.payroll_runs (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index copilot_actions_organisation_idx
  on public.copilot_actions (organisation_id, created_at desc);
create index copilot_actions_request_idx on public.copilot_actions (request_id);
create index copilot_actions_run_idx on public.copilot_actions (run_id);

-- What a draft holds, encrypted, until someone decides on it. It is deleted in that moment.
create table public.copilot_proposals (
  action_id uuid primary key references public.copilot_actions (id) on delete cascade,
  sealed text not null check (length(sealed) between 20 and 200000),
  expires_at timestamptz not null default now() + interval '24 hours'
);

-- Functions ------------------------------------------------------------------------------------

/* Lets an AI help, or stops it. It decides what leaves CONFPAY, so it is for owners. */
create function public.set_copilot_ai(target_organisation uuid, enabled boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if enabled is null
    or not private.has_role(target_organisation, array['owner']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  insert into public.copilot_settings as s (organisation_id, ai_enabled, decided_by)
  values (target_organisation, enabled, caller)
  on conflict (organisation_id) do update
    set ai_enabled = excluded.ai_enabled, decided_by = excluded.decided_by, decided_at = now()
    where s.ai_enabled is distinct from excluded.ai_enabled;
  if found then
    perform private.record(target_organisation, 'copilot.ai_changed',
      jsonb_build_object('to', case when enabled then 'on' else 'off' end));
  end if;
end;
$$;

/* Opens a request, if there is room for one. The limits hold however many servers there are. */
create function public.start_copilot_request(
  target_organisation uuid, conversation uuid, by_model boolean, ai_provider text default null,
  ai_model text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  new_request uuid;
begin
  if conversation is null or by_model is null
    or not private.reads_workforce(target_organisation) then
    raise exception 'not_allowed';
  end if;
  if by_model and not exists (
    select 1 from public.copilot_settings s
    where s.organisation_id = target_organisation and s.ai_enabled
  ) then
    raise exception 'ai_off';
  end if;
  -- A conversation belongs to one person in one organisation.
  if exists (
    select 1 from public.copilot_requests r where r.conversation_id = conversation
      and (r.user_id <> caller or r.organisation_id <> target_organisation)
  ) then
    raise exception 'not_allowed';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('copilot/' || target_organisation, 0));
  if (select count(*) from public.copilot_requests r
      where r.user_id = caller and r.started_at > now() - interval '5 minutes') >= 20 then
    raise exception 'too_fast';
  end if;
  if by_model and (select count(*) from public.copilot_requests r
      where r.organisation_id = target_organisation and r.answered_by = 'model'
        and r.started_at > now() - interval '24 hours') >= 300 then
    raise exception 'daily_limit';
  end if;

  insert into public.copilot_requests (
    organisation_id, user_id, conversation_id, answered_by, provider, model
  ) values (
    target_organisation, caller, conversation, case when by_model then 'model' else 'checks' end,
    case when by_model then ai_provider end, case when by_model then ai_model end
  ) returning id into new_request;
  return new_request;
end;
$$;

/* Closes a request, once, with what it used and what was said. */
create function public.finish_copilot_request(
  target_request uuid, outcome text, why text default null, tokens_in integer default 0,
  tokens_out integer default 0, question text default null, answer text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if outcome not in ('answered', 'failed', 'stopped') then raise exception 'not_allowed'; end if;
  update public.copilot_requests r set status = outcome, failure = why, finished_at = now(),
    input_tokens = greatest(coalesce(tokens_in, 0), 0),
    output_tokens = greatest(coalesce(tokens_out, 0), 0)
  where r.id = target_request and r.user_id = caller and r.status = 'running';
  if not found then raise exception 'not_allowed'; end if;
  insert into public.copilot_messages (request_id, author, sealed)
  select target_request, said.author, said.sealed
  from (values (1, 'you', question), (2, 'copilot', answer)) said (place, author, sealed)
  where said.sealed is not null order by said.place;
end;
$$;

/* Notes one use of a tool. With `draft`, it is a proposal that waits for a person. */
create function public.record_copilot_action(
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

/* Takes a proposal to act on it, so that two clicks cannot save it twice. One that was taken and
   never finished can be taken again after two minutes. */
create function public.claim_copilot_proposal(target_action uuid) returns text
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

/* Ends a proposal: "confirmed" with the run it became, "discarded", or "proposed" again when saving
   it did not work. */
create function public.settle_copilot_proposal(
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

/* Forgets what was said in one's own conversations. What was done stays on record. */
create function public.clear_copilot_messages(target_organisation uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.copilot_messages m using public.copilot_requests r
  where r.id = m.request_id and r.organisation_id = target_organisation
    and r.user_id = private.require_user();
$$;

/* Words go after 30 days, drafts nobody decided on after one, and the record of use after a year. */
create function private.tidy_copilot() returns void
language sql security definer set search_path = ''
as $$
  delete from public.copilot_messages where created_at < now() - interval '30 days';
  with old as (
    delete from public.copilot_proposals where expires_at < now() returning action_id
  )
  update public.copilot_actions a set outcome = 'expired', decided_at = now()
  from old where a.id = old.action_id and a.outcome in ('proposed', 'confirming');
  update public.copilot_requests set status = 'failed', failure = 'lost', finished_at = now()
  where status = 'running' and started_at < now() - interval '1 hour';
  delete from public.copilot_requests where started_at < now() - interval '1 year';
$$;

-- Row level security ---------------------------------------------------------------------------

alter table public.copilot_settings enable row level security;
alter table public.copilot_requests enable row level security;
alter table public.copilot_messages enable row level security;
alter table public.copilot_actions enable row level security;
alter table public.copilot_proposals enable row level security;

revoke all on public.copilot_settings, public.copilot_requests, public.copilot_messages,
  public.copilot_actions, public.copilot_proposals from anon, authenticated;
-- Nobody writes these directly, and proposals are only handed out by claim_copilot_proposal().
grant select on public.copilot_settings, public.copilot_requests, public.copilot_messages,
  public.copilot_actions to authenticated;

create policy "The employer side sees whether an AI may help" on public.copilot_settings
  for select to authenticated using (private.reads_workforce(organisation_id));

/* One's own use, while still on the team, and everyone's for those who read the activity log. */
create function private.reads_copilot_use(target_organisation uuid, used_by uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(
    target_organisation, array['owner', 'admin', 'auditor']::public.member_role[]
  ) or (used_by = private.current_user_id() and private.reads_workforce(target_organisation));
$$;
create policy "People see their own requests, and overseers all of them" on public.copilot_requests
  for select to authenticated using (private.reads_copilot_use(organisation_id, user_id));
create policy "People see what it did for them, and overseers all of it" on public.copilot_actions
  for select to authenticated using (private.reads_copilot_use(organisation_id, user_id));
create policy "Only whoever said it reads what was said" on public.copilot_messages
  for select to authenticated using (exists (
    select 1 from public.copilot_requests r where r.id = request_id
      and r.user_id = (select private.current_user_id())
      and private.reads_workforce(r.organisation_id)
  ));

-- Function grants ------------------------------------------------------------------------------

revoke all on all functions in schema private from public;
grant execute on function private.reads_copilot_use(uuid, uuid) to authenticated;
revoke all on function
  public.set_copilot_ai(uuid, boolean),
  public.start_copilot_request(uuid, uuid, boolean, text, text),
  public.finish_copilot_request(uuid, text, text, integer, integer, text, text),
  public.record_copilot_action(uuid, text, text, jsonb, text),
  public.claim_copilot_proposal(uuid),
  public.settle_copilot_proposal(uuid, text, uuid),
  public.clear_copilot_messages(uuid)
from public, anon, authenticated;
grant execute on function
  public.set_copilot_ai(uuid, boolean),
  public.start_copilot_request(uuid, uuid, boolean, text, text),
  public.finish_copilot_request(uuid, text, text, integer, integer, text, text),
  public.record_copilot_action(uuid, text, text, jsonb, text),
  public.claim_copilot_proposal(uuid),
  public.settle_copilot_proposal(uuid, text, uuid),
  public.clear_copilot_messages(uuid)
to authenticated;

-- Tidying up -----------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('confpay-copilot-tidy', '41 3 * * *', 'select private.tidy_copilot()');
  end if;
end;
$$;

commit;
