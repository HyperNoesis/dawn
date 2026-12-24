-- Restrict hosted video quota claims to the trusted server role.
revoke all on function public.claim_video_slot() from public, anon, authenticated;

drop function if exists public.claim_video_job();
drop function if exists public.claim_video_job(uuid);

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

revoke all on function public.claim_video_job(uuid) from public, anon, authenticated;
grant execute on function public.claim_video_job(uuid) to service_role;
