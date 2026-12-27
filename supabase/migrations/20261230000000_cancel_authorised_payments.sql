/*
 * Lets a payment be cancelled after it was authorised, for as long as nothing has been sent for it.
 * Sending holds the same row while it claims a transfer, so of the two only the first goes through.
 */
create or replace function public.cancel_payment(target_request uuid) returns void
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
  if request.status not in ('pending', 'approved', 'authorised') then
    raise exception 'payment_decided';
  end if;
  if exists (
    select 1 from public.payment_items i join public.payment_transfers t on t.item_id = i.id
    where i.request_id = request.id and t.status in ('sending', 'submitted', 'confirmed')
  ) then
    raise exception 'payment_sent';
  end if;
  update public.payment_requests set status = 'cancelled' where id = request.id;
end;
$$;
