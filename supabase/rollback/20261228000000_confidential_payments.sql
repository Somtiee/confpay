/*
 * Undoes supabase/migrations/20261228000000_confidential_payments.sql. It deletes the record of who
 * each request paid and of every transfer. Nothing on the blockchain changes.
 */
begin;

drop function public.my_payments();
drop function public.check_transfer(uuid, uuid, boolean);
drop function public.settle_transfer(uuid, uuid, text, jsonb);
drop function public.release_transfer(uuid, uuid);
drop function public.record_transfer(uuid, uuid, text);
drop function public.start_transfer(uuid, uuid, integer, text);
drop function private.held_transfer(uuid, uuid);
drop function public.request_payment(uuid, text, text, text, jsonb);
drop table public.payment_transfers;
drop table public.payment_items;
drop function private.audit_payment_transfer();
drop function private.is_payout_wallet(uuid, uuid, text);
alter table public.payment_requests drop column contents_salt;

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

create or replace function public.authorise_payment(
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

drop function private.check_sendable(public.payment_requests);
drop function private.may_execute(uuid, uuid);

revoke all on function public.request_payment(uuid, text, text, integer)
from public, anon, authenticated;
grant execute on function public.request_payment(uuid, text, text, integer) to authenticated;

commit;
