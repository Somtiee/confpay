-- Takes 20270101000000_copilot.sql back. Conversations, drafts nobody saved and the record of what
-- the copilot did are deleted. Pay runs that came from a draft stay: they are ordinary runs.

begin;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'confpay-copilot-tidy';
  end if;
end;
$$;

drop function public.set_copilot_ai(uuid, boolean);
drop function public.start_copilot_request(uuid, uuid, boolean, text, text);
drop function public.finish_copilot_request(uuid, text, text, integer, integer, text, text);
drop function public.record_copilot_action(uuid, text, text, jsonb, text);
drop function public.claim_copilot_proposal(uuid);
drop function public.settle_copilot_proposal(uuid, text, uuid);
drop function public.clear_copilot_messages(uuid);
drop function private.tidy_copilot();
drop table public.copilot_proposals, public.copilot_actions, public.copilot_messages,
  public.copilot_requests, public.copilot_settings;
drop function private.reads_copilot_use(uuid, uuid);

commit;
