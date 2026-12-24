-- AI video limits, so a free GPU budget cannot be drained: 3 per person and 20 in total per day.
create table if not exists public.video_jobs (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.video_jobs enable row level security;
revoke all on public.video_jobs from anon, authenticated;
create or replace function public.claim_video_slot() returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('claim_video_slot'));
  if (select count(*) from video_jobs where user_id = auth.uid() and created_at > now() - interval '1 day') >= 3 then raise exception 'You have used your 3 videos for today.'; end if;
  if (select count(*) from video_jobs where created_at > now() - interval '1 day') >= 20 then raise exception 'Video is busy today. Try tomorrow.'; end if;
  insert into video_jobs (user_id) values (auth.uid()); return true;
end $$;
revoke execute on function public.claim_video_slot() from public, anon;
grant execute on function public.claim_video_slot() to authenticated;
