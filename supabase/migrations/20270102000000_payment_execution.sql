/*
 * Carrying out payments: what each attempt went through, which changes of state are possible at all,
 * and a check that follows transactions on chain when nobody has the page open.
 *
 * It adds to payment_transfers. There is still one payment service, and still nothing here that can
 * sign or send. Old code works with this migration, so it can be run before the site is updated.
 *
 * Undo with supabase/rollback/20270102000000_payment_execution.sql.
 */
begin;

-- One attempt ---------------------------------------------------------------------------------

alter table public.payment_transfers
  -- 1 for the first attempt at this person's payment, 2 for the next, and so on.
  add column number smallint,
  -- How far the browser got before there was a transaction. Only for people to read.
  add column step text check (step in ('encrypting', 'signing')),
  add column submitted_at timestamptz,
  add column ended_at timestamptz,
  -- Why an attempt that sent nothing was given up.
  add column ended_because text check (ended_because in (
    'declined',   -- the wallet said no
    'not_asked',  -- it stopped before the wallet was asked
    'replaced',   -- another transaction of the treasury took its place
    'given_up'    -- a person said that nothing was sent, and the chain agreed
  )),
  -- A code for what went wrong in the browser, such as no_gas. Never a message, which could hold more.
  add column problem text check (problem ~ '^[a-z_]{1,40}$'),
  -- From the chain: who sent the transaction, and what it cost.
  add column sent_by text check (sent_by ~ '^0x[0-9a-fA-F]{40}$'),
  add column gas_used bigint check (gas_used >= 0),
  add column gas_price bigint check (gas_price >= 0),
  -- What the last look at the chain found.
  add column looked_at timestamptz,
  add column looks integer not null default 0,
  add column last_seen text check (last_seen in ('missing', 'pending', 'mined')),
  add column confirmations integer check (confirmations >= 0),
  add column tx_nonce integer,
  -- Where a search for a transaction nobody reported starts, and how far it has got.
  add column started_block bigint,
  add column searched_block bigint;

update public.payment_transfers t set number = n.number
from (
  select id, row_number() over (partition by item_id order by started_at, id) as number
  from public.payment_transfers
) n where n.id = t.id;
alter table public.payment_transfers alter column number set not null;
create unique index payment_transfers_number_idx on public.payment_transfers (item_id, number);

alter table public.payment_transfers drop constraint payment_transfers_status_check;
alter table public.payment_transfers add constraint payment_transfers_status_check check (status in (
  'sending',    -- claimed; the wallet has been or is about to be asked
  'submitted',  -- the wallet gave a transaction hash
  'confirmed',  -- the server found the transfer on chain
  'short',      -- it is on chain, but the payer decrypted another amount than was owed
  'failed',     -- the transaction was reverted
  'released',   -- given up before anything was sent, checked on chain
  'extra'       -- given up, yet a transaction turned up while another attempt was under way
));
alter table public.payment_transfers add check (status <> 'extra' or tx_hash is not null);
drop index public.payment_transfers_proof_idx;
create unique index payment_transfers_proof_idx on public.payment_transfers (tx_hash, log_index)
  where status in ('confirmed', 'short', 'extra');
create index payment_transfers_open_idx on public.payment_transfers (looked_at)
  where status in ('sending', 'submitted', 'extra');

/* The order things can happen in. Every function below goes through this, and so would a mistake in
   one of them: a payment that has arrived can never become one that may be sent again. */
create function private.guard_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'sending' then raise exception 'transfer_state'; end if;
    select coalesce(max(t.number), 0) + 1 into new.number
    from public.payment_transfers t where t.item_id = new.item_id;
    return new;
  end if;
  if (new.id, new.item_id, new.number, new.started_at, new.treasury_nonce, new.recipient_balance)
    is distinct from
    (old.id, old.item_id, old.number, old.started_at, old.treasury_nonce, old.recipient_balance)
  then
    raise exception 'transfer_state';
  end if;
  if new.status <> old.status and not new.status = any (case old.status
    when 'sending' then array['submitted', 'confirmed', 'failed', 'released']
    when 'submitted' then array['confirmed', 'failed', 'released']
    when 'confirmed' then array['short']
    -- It was given up, and then it turned out to have been sent.
    when 'released' then array['submitted', 'confirmed', 'failed', 'extra']
    when 'extra' then array['submitted', 'failed']
    -- What failed or moved the wrong amount stays that way. Paying again is another attempt.
    else '{}'::text[]
  end) then
    raise exception 'transfer_state' using detail = old.status || ' to ' || new.status;
  end if;
  if old.status in ('confirmed', 'short', 'failed') and (
    new.tx_hash, new.log_index, new.encrypted_amount, new.block_number, new.confirmed_at
  ) is distinct from (
    old.tx_hash, old.log_index, old.encrypted_amount, old.block_number, old.confirmed_at
  ) then
    raise exception 'transfer_state';
  end if;
  if old.amount_checked_at is not null and new.amount_checked_at is distinct from old.amount_checked_at
  then
    raise exception 'transfer_state';
  end if;
  if new.status <> old.status then
    new.ended_at := case when new.status in ('confirmed', 'short', 'failed', 'released') then now() end;
  end if;
  if new.tx_hash is not null and old.tx_hash is null then
    new.submitted_at := coalesce(new.submitted_at, now());
  end if;
  return new;
end;
$$;
create trigger payment_transfers_guard before insert or update on public.payment_transfers
  for each row execute function private.guard_payment_transfer();

-- What happened to it --------------------------------------------------------------------------

/* Every step of every attempt, in order. Written by the database alone and never changed. */
create table public.payment_transfer_events (
  id bigint generated always as identity primary key,
  transfer_id uuid not null references public.payment_transfers (id) on delete cascade,
  kind text not null check (kind in (
    'started', 'encrypting', 'signing', 'submitted', 'replaced', 'mined', 'missing', 'confirmed',
    'checked', 'short', 'failed', 'released', 'found', 'extra'
  )),
  tx_hash text,
  -- ended_because or problem, whichever says more.
  reason text,
  -- Null when CONFPAY found it by itself.
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payment_transfer_events_idx on public.payment_transfer_events (transfer_id, id);
alter table public.payment_transfer_events enable row level security;
revoke all on public.payment_transfer_events from anon, authenticated;
grant select on public.payment_transfer_events to authenticated;
create policy "Whoever reads a transfer reads its history" on public.payment_transfer_events
  for select to authenticated
  using (exists (select 1 from public.payment_transfers t where t.id = transfer_id));

/* The person a function below is acting for. Null when the server checks by itself. */
create function private.transfer_actor() returns uuid
language sql stable set search_path = ''
as $$ select nullif(current_setting('confpay.actor', true), '')::uuid; $$;

create function private.keep_transfer_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := private.transfer_actor();
  kinds text[] := '{}';
begin
  if tg_op = 'INSERT' then
    insert into public.payment_transfer_events (transfer_id, kind, actor_id)
    values (new.id, 'started', new.started_by);
    return null;
  end if;
  if new.step is distinct from old.step then kinds := kinds || new.step; end if;
  if old.status = 'released' and new.status <> 'released' then kinds := kinds || 'found'::text; end if;
  if new.tx_hash is distinct from old.tx_hash and old.status <> 'released' then
    kinds := kinds || case when old.tx_hash is null then 'submitted' else 'replaced' end;
  end if;
  if new.last_seen is distinct from old.last_seen and new.last_seen in ('missing', 'mined') then
    kinds := kinds || new.last_seen;
  end if;
  if new.status <> old.status and new.status in ('confirmed', 'short', 'failed', 'released', 'extra')
  then
    kinds := kinds || new.status;
  end if;
  if new.status = 'confirmed' and new.amount_checked_at is not null and old.amount_checked_at is null
  then
    kinds := kinds || 'checked'::text;
  end if;
  insert into public.payment_transfer_events (transfer_id, kind, tx_hash, reason, actor_id)
  select new.id, k.kind, new.tx_hash,
    case when k.kind = 'released' then coalesce(new.problem, new.ended_because) end, actor
  from unnest(kinds) with ordinality k(kind, place) order by k.place;
  return null;
end;
$$;
create trigger payment_transfers_keep_event after insert or update on public.payment_transfers
  for each row execute function private.keep_transfer_event();

/* The organisation's activity log. As before, with what was given up, replaced, found again and
   checked. No amounts. */
create or replace function private.audit_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  request public.payment_requests;
  item public.payment_items;
  about jsonb;
  actor uuid := private.transfer_actor();
begin
  select * into item from public.payment_items where id = new.item_id;
  select * into request from public.payment_requests where id = item.request_id;
  about := jsonb_build_object('reference', request.reference, 'transaction', new.tx_hash);

  if old.tx_hash is not null and new.tx_hash <> old.tx_hash and old.status <> 'released' then
    perform private.record(request.organisation_id, 'payment.replaced',
      about || jsonb_build_object('from', old.tx_hash), item.recipient_id, actor);
  end if;
  if new.status <> old.status then
    if old.status = 'released' then
      perform private.record(request.organisation_id, 'payment.found', about, item.recipient_id, actor);
    end if;
    if new.status = 'submitted' and old.status = 'sending' then
      perform private.record(
        request.organisation_id, 'payment.sent', about, item.recipient_id, new.started_by);
    elsif new.status = 'confirmed' then
      perform private.record(
        request.organisation_id, 'payment.confirmed', about, item.recipient_id, actor);
    elsif new.status = 'failed' then
      perform private.record(
        request.organisation_id, 'payment.failed', about, item.recipient_id, actor);
    elsif new.status = 'short' then
      perform private.record(request.organisation_id, 'payment.short', about, item.recipient_id, actor);
    elsif new.status = 'released' then
      perform private.record(request.organisation_id, 'payment.released',
        about || jsonb_build_object('because', new.ended_because), item.recipient_id, actor);
    elsif new.status = 'extra' then
      perform private.record(request.organisation_id, 'payment.extra', about, item.recipient_id, actor);
      perform private.notify_roles(request.organisation_id,
        array['owner', 'admin', 'payroll_manager']::public.member_role[], 'payment.extra',
        jsonb_build_object('reference', request.reference, 'payment', request.id), null);
    end if;
  end if;
  if new.status = 'confirmed' and new.amount_checked_at is not null and old.amount_checked_at is null
  then
    perform private.record(request.organisation_id, 'payment.checked', about, item.recipient_id, actor);
  end if;
  return null;
end;
$$;

-- The steps, for the server only ----------------------------------------------------------------

/* Another attempt at paying the same person the same thing, that is under way or has arrived. In a
   pay run that includes the batches it was sent on in before. */
create function private.has_live_sibling(transfer public.payment_transfers) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.payment_transfers t
    where t.id <> transfer.id and t.status in ('sending', 'submitted', 'confirmed') and (
      t.item_id = transfer.item_id
      or exists (
        select 1 from public.payroll_batch_items a join public.payroll_batch_items b using (run_item_id)
        where a.payment_item_id = transfer.item_id and b.payment_item_id = t.item_id
      )
    )
  );
$$;

/* Once the attempt that stood in its way is over, the one that turned up counts after all. */
create function private.promote_extra(transfer public.payment_transfers) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  waiting public.payment_transfers;
begin
  for waiting in
    select t.* from public.payment_transfers t
    where t.status = 'extra' and (t.item_id = transfer.item_id or exists (
      select 1 from public.payroll_batch_items a join public.payroll_batch_items b using (run_item_id)
      where a.payment_item_id = transfer.item_id and b.payment_item_id = t.item_id
    ))
    order by t.started_at for update
  loop
    if not private.has_live_sibling(waiting) then
      -- What was read on chain is read again: a submitted transfer proves nothing by itself.
      update public.payment_transfers set status = 'submitted', encrypted_amount = null,
        log_index = null, block_number = null, confirmed_at = null
      where id = waiting.id;
    end if;
  end loop;
end;
$$;

/* Without a user, the server acts on what it read on chain by itself. */
create or replace function private.held_transfer(target_user uuid, target_transfer uuid)
returns public.payment_transfers
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers;
  request uuid;
begin
  -- The request first, in the order in which sending and cancelling take them.
  select i.request_id into request from public.payment_transfers t
  join public.payment_items i on i.id = t.item_id where t.id = target_transfer;
  perform 1 from public.payment_requests r where r.id = request for update;
  select t.* into transfer from public.payment_transfers t where t.id = target_transfer for update;
  if transfer.id is null or target_user is not null and not exists (
    select 1 from public.payment_requests r
    where r.id = request and private.may_execute(r.organisation_id, target_user)
  ) then
    raise exception 'not_allowed';
  end if;
  perform set_config('confpay.actor', coalesce(target_user::text, ''), true);
  return transfer;
end;
$$;

drop function public.start_transfer(uuid, uuid, integer, text);
/* Claims one item for one attempt. The unique index settles a race: the loser is refused. */
create function public.start_transfer(
  target_user uuid, target_item uuid, sender_nonce integer, recipient_balance text,
  at_block bigint default null, site text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  item public.payment_items;
  request public.payment_requests;
  new_id uuid;
begin
  select * into item from public.payment_items where id = target_item;
  select * into request from public.payment_requests where id = item.request_id for update;
  if not found or not private.may_execute(request.organisation_id, target_user) then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'authorised' then raise exception 'payment_not_authorised'; end if;
  perform private.check_sendable(request);
  if not private.is_payout_wallet(
    request.organisation_id, item.recipient_id, item.recipient_address
  ) then
    raise exception 'recipient_changed';
  end if;
  if exists (
    select 1 from public.payment_transfers t where t.item_id = item.id and t.status = 'extra'
  ) then
    raise exception 'transfer_exists';
  end if;

  insert into public.payment_transfers (
    item_id, started_by, treasury_nonce, recipient_balance, started_block, searched_block
  )
  values (item.id, target_user, sender_nonce, $4, at_block, at_block)
  on conflict (item_id) where status in ('sending', 'submitted', 'confirmed') do nothing
  returning id into new_id;
  if new_id is null then raise exception 'transfer_exists'; end if;
  if site like 'https://%' then
    update private.reconciler set site_url = rtrim(site, '/') where site_url is distinct from rtrim(site, '/');
  end if;
  return new_id;
end;
$$;

/* Everything start_transfer would insist on, without starting anything: for the checklist someone
   reads first. `changed` lists the items whose recipient is no longer paid to that wallet. */
create function public.payment_readiness(target_user uuid, target_request uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'signer', private.may_execute(r.organisation_id, target_user),
    'authorised', r.status = 'authorised',
    'in_time', r.expires_at > now(),
    'approved', private.has_enough_approvals(r),
    'treasury', exists (
      select 1 from public.treasury_wallets t where t.organisation_id = r.organisation_id
        and t.address = r.treasury_address and t.verified_at is not null
    ),
    'held', exists (
      select 1 from public.payroll_batches b join public.payroll_runs p on p.id = b.run_id
      where b.request_id = r.id and p.status in ('paused', 'cancelled')
    ),
    'changed', coalesce((
      select jsonb_agg(i.id) from public.payment_items i where i.request_id = r.id
        and not private.is_payout_wallet(r.organisation_id, i.recipient_id, i.recipient_address)
    ), '[]')
  )
  from public.payment_requests r where r.id = target_request;
$$;

/* How far the browser is. It goes forward only, and changes nothing about what may happen next. */
create function public.mark_transfer(target_user uuid, target_transfer uuid, reached text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status = 'sending' and (
    transfer.step is null or transfer.step = 'encrypting' and reached = 'signing'
  ) then
    update public.payment_transfers set step = reached where id = transfer.id;
  end if;
end;
$$;

/* Keeps the hash the wallet gave, before anyone knows how it ends. A hash that comes late is kept
   too, whatever was decided about the attempt meanwhile: it is money that may have moved. */
drop function public.record_transfer(uuid, uuid, text);
create function public.record_transfer(
  target_user uuid, target_transfer uuid, transaction_hash text, seen_in_block boolean default false
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.tx_hash = lower(transaction_hash) and transfer.status <> 'released' then return; end if;
  if transfer.status not in ('sending', 'submitted', 'released') then
    raise exception 'transfer_settled';
  end if;
  if exists (
    select 1 from public.payment_transfers t
    where t.tx_hash = lower(transaction_hash) and t.id <> transfer.id
  ) then
    raise exception 'transaction_used';
  end if;
  -- Two attempts at the same payment look the same in a block. Nobody has said which one the newer
  -- attempt sent yet, so it could be that.
  if seen_in_block and transfer.status = 'released' and exists (
    select 1 from public.payment_transfers t
    where t.item_id = transfer.item_id and t.id <> transfer.id and t.status = 'sending'
  ) then
    raise exception 'sibling_waiting';
  end if;
  update public.payment_transfers set
    status = case
      when transfer.status = 'released' and private.has_live_sibling(transfer) then 'extra'
      else 'submitted'
    end,
    tx_hash = lower(transaction_hash), last_seen = null, tx_nonce = null,
    ended_because = null, problem = null
  where id = transfer.id;
end;
$$;

drop function public.release_transfer(uuid, uuid);
/* Gives up an attempt that sent nothing. The server has checked that on chain. */
create function public.release_transfer(
  target_user uuid, target_transfer uuid, because text default 'given_up',
  what_happened text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status not in ('sending', 'submitted') then raise exception 'transfer_settled'; end if;
  update public.payment_transfers set
    status = 'released', ended_because = because, problem = what_happened
  where id = transfer.id;
  perform private.promote_extra(transfer);
end;
$$;

drop function public.settle_transfer(uuid, uuid, text, jsonb);
/* What the server read on chain. Without a proof, the transaction was reverted. `cost` holds
   {sent_by, gas_used, gas_price}. */
create function public.settle_transfer(
  target_user uuid, target_transfer uuid, transaction_hash text, proof jsonb default null,
  cost jsonb default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status not in ('sending', 'submitted', 'released', 'extra')
    or transfer.status = 'extra' and transfer.confirmed_at is not null then
    raise exception 'transfer_settled';
  end if;
  update public.payment_transfers set
    status = case
      when proof is null then 'failed'
      when transfer.status = 'extra'
        or transfer.status = 'released' and private.has_live_sibling(transfer) then 'extra'
      else 'confirmed'
    end,
    tx_hash = lower(transaction_hash),
    encrypted_amount = proof ->> 'encrypted_amount',
    log_index = (proof ->> 'log_index')::integer,
    block_number = (proof ->> 'block_number')::bigint,
    confirmed_at = (proof ->> 'confirmed_at')::timestamptz,
    sent_by = cost ->> 'sent_by',
    gas_used = (cost ->> 'gas_used')::bigint,
    gas_price = (cost ->> 'gas_price')::bigint,
    ended_because = null, problem = null
  where id = transfer.id;
  if proof is null then perform private.promote_extra(transfer); end if;
exception when unique_violation then
  raise exception 'transaction_used';
end;
$$;

-- Looking after them ----------------------------------------------------------------------------

/* What has to be known about an attempt to look for it on chain. */
create function private.transfer_facts(t public.payment_transfers) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id, 'status', t.status, 'tx_hash', t.tx_hash, 'tx_nonce', t.tx_nonce,
    'started_at', t.started_at, 'treasury_nonce', t.treasury_nonce,
    'recipient_balance', t.recipient_balance, 'searched_block', t.searched_block,
    'ended_because', t.ended_because, 'payer', r.treasury_address, 'recipient', i.recipient_address
  )
  from public.payment_items i join public.payment_requests r on r.id = i.request_id
  where i.id = t.item_id;
$$;

/* Writes down what a look at the chain found, when that settles nothing yet. */
create function public.note_look(
  target_transfer uuid, seen text default null, blocks integer default null,
  nonce integer default null, searched bigint default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('confpay.actor', '', true);
  update public.payment_transfers t set
    looked_at = now(), looks = t.looks + 1,
    last_seen = coalesce(seen, t.last_seen),
    confirmations = coalesce(blocks, t.confirmations),
    tx_nonce = coalesce(note_look.nonce, t.tx_nonce),
    searched_block = greatest(t.searched_block, searched)
  where t.id = target_transfer;
end;
$$;

/* Attempts at this payment that were given up on someone's word. Before the wallet is asked again,
   the server makes sure that none of them went through after all. */
create function public.earlier_attempts(target_item uuid) returns setof jsonb
language sql stable security definer set search_path = ''
as $$
  select private.transfer_facts(t) from public.payment_transfers t
  where t.status = 'released' and t.ended_because in ('given_up', 'replaced') and (
    t.item_id = target_item or exists (
      select 1 from public.payroll_batch_items a join public.payroll_batch_items b using (run_item_id)
      where a.payment_item_id = target_item and b.payment_item_id = t.item_id
    )
  );
$$;

/* One row: where the site is, and when it last checked. A ticket is good for one request. */
create table private.reconciler (
  only_row boolean primary key default true check (only_row),
  site_url text check (site_url like 'https://%'),
  ticket text,
  ticket_until timestamptz,
  asked_at timestamptz,
  answered_at timestamptz
);
insert into private.reconciler default values;

/* Attempts it is time to look at. Often at first, then less so: a transaction that has been missing
   for a day is not going to turn up in the next minute. */
create function private.due_transfers() returns setof public.payment_transfers
language sql stable security definer set search_path = ''
as $$
  select t.* from public.payment_transfers t
  where (
    t.status = 'submitted'
    or t.status = 'extra' and t.confirmed_at is null
    -- Without a hash, the wallet is given a moment first.
    or t.status = 'sending' and t.started_at < now() - interval '2 minutes'
    -- Given up by a person. If its request was still open in the wallet, it can be confirmed yet.
    or t.status = 'released' and t.ended_because = 'given_up'
      and t.ended_at > now() - interval '1 day'
      and not exists (
        select 1 from public.payment_transfers s where s.item_id = t.item_id and s.status = 'sending'
      )
  ) and (
    t.looked_at is null or t.looked_at < now() - case
      when t.started_at > now() - interval '1 hour' then interval '45 seconds'
      when t.started_at > now() - interval '1 day' then interval '10 minutes'
      else interval '6 hours'
    end
  );
$$;

/* Hands the server what is due, against a ticket the database gave it. */
create function public.claim_reconciliation(given_ticket text, how_many integer) returns setof jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers;
begin
  update private.reconciler set ticket = null, ticket_until = null, answered_at = now()
  where ticket = given_ticket and ticket_until > now();
  if not found then raise exception 'ticket_refused'; end if;
  for transfer in
    select t.* from public.payment_transfers t
    where t.id in (select d.id from private.due_transfers() d)
    order by t.looked_at nulls first, t.started_at limit least(how_many, 50)
    for update skip locked
  loop
    update public.payment_transfers set looked_at = now() where id = transfer.id;
    return next private.transfer_facts(transfer);
  end loop;
end;
$$;

/* Asks the site to look, if there is anything to look at. The database cannot read the chain. */
create function private.call_reconciler() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  site text;
  new_ticket text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from private.due_transfers()) then return 'nothing due'; end if;
  update private.reconciler
  set ticket = new_ticket, ticket_until = now() + interval '2 minutes', asked_at = now()
  where site_url is not null returning site_url into site;
  if site is null then return 'site unknown'; end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    return 'cannot call';
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 55000)'
  using site || '/api/payments/reconcile',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || new_ticket),
    '{}'::jsonb;
  return 'asked';
end;
$$;

/* Whether that works, for the people who depend on it. */
create function public.reconciler_state() returns table (asked_at timestamptz, answered_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.asked_at, r.answered_at from private.reconciler r
  where private.current_user_id() is not null;
$$;

-- Leaving someone out ----------------------------------------------------------------------------

/* Whether what is left of a run may be given up on. Not while anything is on its way. Someone whose
   payment is declined again and again would otherwise hold up the run until the approval expires. */
create function private.may_leave_out(run public.payroll_runs) returns boolean
language sql stable security definer set search_path = ''
as $$
  select run.status in ('partially_completed', 'failed') or run.status = 'processing'
    and not exists (select 1 from private.run_progress(run.id) p where p.state = 'moving');
$$;

create or replace function private.guard_payroll_run_item() returns trigger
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
      or old.excluded_reason is null and private.may_leave_out(run))
  then
    return new;
  end if;
  raise exception 'run_locked';
end;
$$;

create or replace function public.leave_out_unpaid(target_item uuid, reason text) returns void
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
  if not private.may_leave_out(run) or not exists (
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

-- Function grants --------------------------------------------------------------------------------

revoke all on function
  private.guard_payment_transfer(),
  private.may_leave_out(public.payroll_runs),
  private.transfer_actor(),
  private.keep_transfer_event(),
  private.audit_payment_transfer(),
  private.has_live_sibling(public.payment_transfers),
  private.promote_extra(public.payment_transfers),
  private.held_transfer(uuid, uuid),
  private.transfer_facts(public.payment_transfers),
  private.due_transfers(),
  private.call_reconciler()
from public;
revoke all on function
  public.start_transfer(uuid, uuid, integer, text, bigint, text),
  public.payment_readiness(uuid, uuid),
  public.mark_transfer(uuid, uuid, text),
  public.record_transfer(uuid, uuid, text, boolean),
  public.release_transfer(uuid, uuid, text, text),
  public.settle_transfer(uuid, uuid, text, jsonb, jsonb),
  public.note_look(uuid, text, integer, integer, bigint),
  public.earlier_attempts(uuid),
  public.claim_reconciliation(text, integer),
  public.reconciler_state()
from public, anon, authenticated;
grant execute on function
  public.start_transfer(uuid, uuid, integer, text, bigint, text),
  public.payment_readiness(uuid, uuid),
  public.mark_transfer(uuid, uuid, text),
  public.record_transfer(uuid, uuid, text, boolean),
  public.release_transfer(uuid, uuid, text, text),
  public.settle_transfer(uuid, uuid, text, jsonb, jsonb),
  public.note_look(uuid, text, integer, integer, bigint),
  public.earlier_attempts(uuid),
  public.claim_reconciliation(text, integer)
to service_role;
grant execute on function public.reconciler_state() to authenticated;

-- Every minute ----------------------------------------------------------------------------------

/* pg_net lets the database call the site. Without it or pg_cron (the tests have neither), payments
   are checked whenever someone has them open, and the page says so. */
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('confpay-reconcile', '* * * * *', 'select private.call_reconciler()');
  end if;
end;
$$;

commit;
