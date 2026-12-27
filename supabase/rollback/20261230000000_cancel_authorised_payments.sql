/*
 * Undoes supabase/migrations/20261230000000_cancel_authorised_payments.sql: an authorised payment can
 * no longer be cancelled. Payments already cancelled stay cancelled.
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
  if request.status not in ('pending', 'approved') then raise exception 'payment_decided'; end if;
  update public.payment_requests set status = 'cancelled' where id = request.id;
end;
$$;
