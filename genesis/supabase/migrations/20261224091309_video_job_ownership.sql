-- Secure ownership for hosted Genesis AI video jobs.
-- The Modal FunctionCall ID is server-only; authenticated clients receive only the numeric job ID.
alter table public.video_jobs
  add column if not exists modal_call_id text;

create unique index if not exists video_jobs_modal_call_id_uidx
  on public.video_jobs (modal_call_id)
  where modal_call_id is not null;

-- Retire the browser-callable legacy quota RPC.
revoke all on function public.claim_video_slot() from public, anon, authenticated;

-- The trusted video server supplies the user ID only after verifying the user's Supabase access token.
drop function if exists public.claim_video_job();
create or replace function public.claim_video_job(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job_id bigint;
begin
  if p_user_id is null then
    raise exception 'A verified user is required' using errcode = '22004';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('claim_video_slot'));

  if (
    select count(*)
    from public.video_jobs
    where user_id = p_user_id
      and created_at > pg_catalog.now() - interval '1 day'
  ) >= 3 then
    raise exception 'You have used your 3 videos for today.';
  end if;

  if (
    select count(*)
    from public.video_jobs
    where created_at > pg_catalog.now() - interval '1 day'
  ) >= 20 then
    raise exception 'Video is busy today. Try tomorrow.';
  end if;

  insert into public.video_jobs (user_id)
  values (p_user_id)
  returning id into v_job_id;

  return v_job_id;
end;
$function$;

-- Only the trusted backend's service-role credential can claim quota.
revoke all on function public.claim_video_job(uuid) from public, anon, authenticated;
grant execute on function public.claim_video_job(uuid) to service_role;
