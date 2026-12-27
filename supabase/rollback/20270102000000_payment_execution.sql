/*
 * Undoes supabase/migrations/20270102000000_payment_execution.sql: the history and details of each
 * attempt are deleted, and transactions are no longer followed when nobody has the page open.
 *
 * Attempts marked "extra" have no place in the old tables. Look at them first: each is a transaction
 * that turned up after its attempt was given up, so someone may have been paid twice. This stops
 * while there are any.
 */
begin;

do $$
begin
  if exists (select 1 from public.payment_transfers where status = 'extra') then
    raise exception 'Settle the transfers with status extra first';
  end if;
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'confpay-reconcile';
  end if;
end;
$$;

drop function public.payment_readiness(uuid, uuid), public.mark_transfer(uuid, uuid, text),
  public.note_look(uuid, text, integer, integer, bigint),
  public.earlier_attempts(uuid), public.claim_reconciliation(text, integer), public.reconciler_state(),
  private.call_reconciler(), private.due_transfers(), private.transfer_facts(public.payment_transfers),
  public.start_transfer(uuid, uuid, integer, text, bigint, text),
  public.record_transfer(uuid, uuid, text, boolean),
  public.release_transfer(uuid, uuid, text, text),
  public.settle_transfer(uuid, uuid, text, jsonb, jsonb),
  private.promote_extra(public.payment_transfers), private.has_live_sibling(public.payment_transfers);
drop table private.reconciler, public.payment_transfer_events;
drop trigger payment_transfers_guard on public.payment_transfers;
drop trigger payment_transfers_keep_event on public.payment_transfers;
drop function private.guard_payment_transfer(), private.keep_transfer_event();

-- As they were in 20261228000000_confidential_payments.sql.
create or replace function private.audit_payment_transfer() returns trigger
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

create or replace function private.held_transfer(target_user uuid, target_transfer uuid)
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

drop function private.transfer_actor();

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
      or old.excluded_reason is null and run.status in ('partially_completed', 'failed'))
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
  if run.status not in ('partially_completed', 'failed') or not exists (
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

drop function private.may_leave_out(public.payroll_runs);

drop index public.payment_transfers_open_idx, public.payment_transfers_number_idx,
  public.payment_transfers_proof_idx;
alter table public.payment_transfers
  drop column number, drop column step, drop column submitted_at, drop column ended_at,
  drop column ended_because, drop column problem, drop column sent_by, drop column gas_used,
  drop column gas_price, drop column looked_at, drop column looks, drop column last_seen,
  drop column confirmations, drop column tx_nonce, drop column started_block,
  drop column searched_block,
  drop constraint payment_transfers_status_check;
alter table public.payment_transfers add constraint payment_transfers_status_check
  check (status in ('sending', 'submitted', 'confirmed', 'short', 'failed', 'released'));
create unique index payment_transfers_proof_idx on public.payment_transfers (tx_hash, log_index)
  where status in ('confirmed', 'short');

revoke all on function
  public.start_transfer(uuid, uuid, integer, text), public.record_transfer(uuid, uuid, text),
  public.release_transfer(uuid, uuid),
  public.settle_transfer(uuid, uuid, text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.start_transfer(uuid, uuid, integer, text), public.record_transfer(uuid, uuid, text),
  public.release_transfer(uuid, uuid),
  public.settle_transfer(uuid, uuid, text, jsonb)
to service_role;

commit;
