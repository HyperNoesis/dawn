-- Genesis Live: at most 20 room tokens per person in 10 minutes, so one account cannot burn the monthly call minutes by script.
-- Only the live-token function (service_role) touches this. RLS on with no policy: nobody else can read or write it.
create table if not exists public.live_token_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists live_token_log_user_at on public.live_token_log (user_id, at);
alter table public.live_token_log enable row level security;
revoke all on public.live_token_log from anon, authenticated;

create or replace function public.live_token_allow(who uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(who::text, 0));
  delete from public.live_token_log where user_id = who and at < now() - interval '10 minutes';
  if (select count(*) from public.live_token_log where user_id = who) >= 20 then return false; end if;
  insert into public.live_token_log (user_id) values (who);
  return true;
end $$;

revoke all on function public.live_token_allow(uuid) from public, anon, authenticated;
grant execute on function public.live_token_allow(uuid) to service_role;
