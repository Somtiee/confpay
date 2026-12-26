/*
 * Confidential payments: who a payment request pays, and what became of each transfer on chain.
 *
 * Amounts are kept as the payroll team's own record, readable by the employer side only. The person
 * paid never gets the figure from here: my_payments() leaves it out, and they decrypt the amount
 * that reached them with their own wallet.
 *
 * Undo with supabase/rollback/20261228000000_confidential_payments.sql.
 */

-- Random, so that the hash a signer sees cannot be guessed back into an amount.
alter table public.payment_requests
  add column contents_salt text check (contents_salt ~ '^0x[0-9a-f]{64}$');

create table public.payment_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.payment_requests (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete set null,
  -- The wallet they had chosen when this was prepared. If they change it, the payment stops.
  recipient_address text not null check (recipient_address ~ '^0x[0-9a-fA-F]{40}$'),
  -- In the token's smallest unit, a millionth. The limit keeps it exact in JavaScript too.
  amount bigint not null check (amount between 1 and 1000000000000000)
);
create unique index payment_items_recipient_idx
  on public.payment_items (request_id, lower(recipient_address));
create index payment_items_person_idx on public.payment_items (recipient_id);

/* One attempt at paying one item. It is claimed before the wallet is asked, so two browsers cannot
   pay the same person twice. */
create table public.payment_transfers (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.payment_items (id) on delete cascade,
  status text not null default 'sending' check (status in (
    'sending',    -- claimed; the wallet has been or is about to be asked
    'submitted',  -- the wallet gave a transaction hash
    'confirmed',  -- the server found the transfer on chain
    'short',      -- it is on chain, but the payer decrypted another amount than was owed
    'failed',     -- the transaction was reverted
    'released'    -- given up before anything was sent, checked on chain
  )),
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  -- Both as they were before asking the wallet. If neither moved, nothing was sent.
  treasury_nonce integer not null,
  recipient_balance text not null check (recipient_balance ~ '^0x[0-9a-f]{64}$'),
  tx_hash text check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  -- A pointer to the encrypted amount that moved, public on chain. Not the amount.
  encrypted_amount text check (encrypted_amount ~ '^0x[0-9a-f]{64}$'),
  log_index integer,
  block_number bigint,
  confirmed_at timestamptz,
  -- When the payer decrypted the transferred amount and found it to be what was owed.
  amount_checked_at timestamptz,
  check (status not in ('confirmed', 'short')
    or (tx_hash, encrypted_amount, log_index, block_number, confirmed_at) is not null),
  check (status <> 'submitted' or tx_hash is not null)
);
create unique index payment_transfers_live_idx on public.payment_transfers (item_id)
  where status in ('sending', 'submitted', 'confirmed');
-- One transfer on chain settles one item, whichever organisation asks.
create unique index payment_transfers_proof_idx on public.payment_transfers (tx_hash, log_index)
  where status in ('confirmed', 'short');
create index payment_transfers_item_idx on public.payment_transfers (item_id, started_at desc);

alter table public.payment_items enable row level security;
alter table public.payment_transfers enable row level security;
revoke all on public.payment_items, public.payment_transfers from anon, authenticated;
grant select on public.payment_items, public.payment_transfers to authenticated;

-- Whoever may read a request may read what it pays, which is the employer side only.
create policy "The employer side reads payment items"
  on public.payment_items for select to authenticated
  using (exists (select 1 from public.payment_requests r where r.id = request_id));
create policy "The employer side reads payment transfers"
  on public.payment_transfers for select to authenticated
  using (exists (select 1 from public.payment_items i where i.id = item_id));

-- Audit --------------------------------------------------------------------------------------

create function private.audit_payment_transfer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = new.status or new.status not in ('submitted', 'confirmed', 'short', 'failed') then
    return null;
  end if;
  perform private.record(r.organisation_id,
    'payment.' || case new.status when 'submitted' then 'sent' else new.status end,
    jsonb_build_object('reference', r.reference, 'transaction', new.tx_hash),
    i.recipient_id, new.started_by)
  from public.payment_items i join public.payment_requests r on r.id = i.request_id
  where i.id = new.item_id;
  return null;
end;
$$;
create trigger payment_transfers_audit after update on public.payment_transfers
  for each row execute function private.audit_payment_transfer();

-- Preparing a payment ------------------------------------------------------------------------

/* Whether an address is still where someone in the organisation is paid. */
create function private.is_payout_wallet(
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

drop function public.request_payment(uuid, text, text, integer);

/* Asks for approval of an exact list: `items` holds {recipient, address, amount}. The server works
   out the hash, and checks it against these rows again before anyone can sign for them. */
create function public.request_payment(
  target_organisation uuid, payment_reference text, payment_hash text, payment_salt text,
  items jsonb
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
    organisation_id, reference, contents_hash, contents_salt, payee_count, treasury_address,
    required_approvals, requested_by
  )
  select target_organisation, btrim(payment_reference), payment_hash, payment_salt,
    jsonb_array_length(items), treasury, p.required_approvals, caller
  from public.payment_policies p where p.organisation_id = target_organisation
  returning id into new_id;

  insert into public.payment_items (request_id, recipient_id, recipient_address, amount)
  select new_id, (item ->> 'recipient')::uuid, item ->> 'address', (item ->> 'amount')::bigint
  from jsonb_array_elements(items) item;

  if exists (
    select 1 from public.payment_items i where i.request_id = new_id
      and not private.is_payout_wallet(target_organisation, i.recipient_id, i.recipient_address)
  ) then
    raise exception 'recipient_unverified';
  end if;
  if exists (
    select 1 from public.payment_items i
    where i.request_id = new_id and lower(i.recipient_address) = lower(treasury)
  ) then
    raise exception 'recipient_is_treasury';
  end if;
  return new_id;
end;
$$;

-- Sending it ---------------------------------------------------------------------------------
-- For the server only. Each still checks what the person may do.

/* Whether a request may leave the treasury now: nobody it depends on has changed since approval. */
create function private.check_sendable(request public.payment_requests) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if request.expires_at <= now() then raise exception 'payment_expired'; end if;
  if not private.has_enough_approvals(request) then raise exception 'payment_not_approved'; end if;
  if not exists (
    select 1 from public.treasury_wallets t where t.organisation_id = request.organisation_id
      and t.address = request.treasury_address and t.verified_at is not null
  ) then
    raise exception 'treasury_changed';
  end if;
end;
$$;

create function private.may_execute(target_organisation uuid, target_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.payment_executors e
    join public.member_roles r using (organisation_id, user_id)
    where e.organisation_id = target_organisation and e.user_id = target_user
      and r.role in ('owner', 'admin', 'payroll_manager')
      and private.owns_wallet(target_user, e.address)
  );
$$;

create or replace function public.authorise_payment(
  target_user uuid, target_request uuid, wallet_address text, signed_nonce text, signed text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  request public.payment_requests;
begin
  select * into request from public.payment_requests where id = target_request for update;
  if not found or not private.may_execute(request.organisation_id, target_user) or not exists (
    select 1 from public.payment_executors e
    where e.organisation_id = request.organisation_id and e.user_id = target_user
      and lower(e.address) = lower(wallet_address)
  ) then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'approved' then raise exception 'payment_not_approved'; end if;
  perform private.check_sendable(request);
  if exists (
    select 1 from public.payment_items i where i.request_id = request.id
      and not private.is_payout_wallet(request.organisation_id, i.recipient_id, i.recipient_address)
  ) then
    raise exception 'recipient_changed';
  end if;

  insert into public.payment_authorisations (request_id, user_id, address, nonce, signature)
  values (request.id, target_user, wallet_address, signed_nonce, signed);
  update public.payment_requests set status = 'authorised' where id = request.id;
  perform private.record(request.organisation_id, 'payment.authorised',
    jsonb_build_object('reference', request.reference), null, target_user);
end;
$$;

/* Claims one item for one attempt. The unique index settles a race: the loser is refused. */
create function public.start_transfer(
  target_user uuid, target_item uuid, sender_nonce integer, recipient_balance text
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

  insert into public.payment_transfers (item_id, started_by, treasury_nonce, recipient_balance)
  values (item.id, target_user, sender_nonce, $4)
  on conflict (item_id) where status in ('sending', 'submitted', 'confirmed') do nothing
  returning id into new_id;
  if new_id is null then raise exception 'transfer_exists'; end if;
  return new_id;
end;
$$;

/* Finds a transfer for someone who may act on it, and holds it until the change is made. */
create function private.held_transfer(target_user uuid, target_transfer uuid)
returns public.payment_transfers
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers;
begin
  select t.* into transfer from public.payment_transfers t where t.id = target_transfer for update;
  if not found or not exists (
    select 1 from public.payment_items i join public.payment_requests r on r.id = i.request_id
    where i.id = transfer.item_id and private.may_execute(r.organisation_id, target_user)
  ) then
    raise exception 'not_allowed';
  end if;
  return transfer;
end;
$$;

/* Keeps the hash the wallet gave, before anyone knows how it ends. */
create function public.record_transfer(target_user uuid, target_transfer uuid, transaction_hash text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status not in ('sending', 'submitted') then raise exception 'transfer_settled'; end if;
  update public.payment_transfers set status = 'submitted', tx_hash = lower(transaction_hash)
  where id = transfer.id;
end;
$$;

/* Gives up an attempt that sent nothing. The server has checked that on chain. */
create function public.release_transfer(target_user uuid, target_transfer uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status not in ('sending', 'submitted') then raise exception 'transfer_settled'; end if;
  update public.payment_transfers set status = 'released' where id = transfer.id;
end;
$$;

/* What the server read on chain. Without a proof, the transaction was reverted. */
create function public.settle_transfer(
  target_user uuid, target_transfer uuid, transaction_hash text, proof jsonb default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status not in ('sending', 'submitted') then raise exception 'transfer_settled'; end if;
  update public.payment_transfers set
    status = case when proof is null then 'failed' else 'confirmed' end,
    tx_hash = lower(transaction_hash),
    encrypted_amount = proof ->> 'encrypted_amount',
    log_index = (proof ->> 'log_index')::integer,
    block_number = (proof ->> 'block_number')::bigint,
    confirmed_at = (proof ->> 'confirmed_at')::timestamptz
  where id = transfer.id;
exception when unique_violation then
  raise exception 'transaction_used';
end;
$$;

/* What the payer found on decrypting the transferred amount. The amount itself is not sent. */
create function public.check_transfer(target_user uuid, target_transfer uuid, in_full boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  transfer public.payment_transfers := private.held_transfer(target_user, target_transfer);
begin
  if transfer.status <> 'confirmed' or transfer.amount_checked_at is not null then
    raise exception 'transfer_settled';
  end if;
  update public.payment_transfers set
    status = case when in_full then 'confirmed' else 'short' end, amount_checked_at = now()
  where id = transfer.id;
end;
$$;

-- For the person who is paid -----------------------------------------------------------------

/* Their own payments, without the amount. Row level security would show them the whole row. */
create function public.my_payments() returns table (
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

-- Function grants ----------------------------------------------------------------------------

revoke all on function
  private.audit_payment_transfer(),
  private.is_payout_wallet(uuid, uuid, text),
  private.check_sendable(public.payment_requests),
  private.may_execute(uuid, uuid),
  private.held_transfer(uuid, uuid)
from public;
revoke all on function
  public.request_payment(uuid, text, text, text, jsonb),
  public.authorise_payment(uuid, uuid, text, text, text),
  public.start_transfer(uuid, uuid, integer, text),
  public.record_transfer(uuid, uuid, text),
  public.release_transfer(uuid, uuid),
  public.settle_transfer(uuid, uuid, text, jsonb),
  public.check_transfer(uuid, uuid, boolean),
  public.my_payments()
from public, anon, authenticated;
grant execute on function
  public.request_payment(uuid, text, text, text, jsonb),
  public.my_payments()
to authenticated;
grant execute on function
  public.authorise_payment(uuid, uuid, text, text, text),
  public.start_transfer(uuid, uuid, integer, text),
  public.record_transfer(uuid, uuid, text),
  public.release_transfer(uuid, uuid),
  public.settle_transfer(uuid, uuid, text, jsonb),
  public.check_transfer(uuid, uuid, boolean)
to service_role;
