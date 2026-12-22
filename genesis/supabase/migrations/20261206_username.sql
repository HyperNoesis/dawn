-- Genesis: usernames. Run once in Supabase > SQL Editor before the chat and friends files. Safe to re-run.
alter table public.profiles add column if not exists username text;

-- Accounts that have no profile row yet get one.
insert into public.profiles (id, name, email)
select u.id, coalesce(nullif(btrim(u.raw_user_meta_data->>'name'), ''), 'Creator'), coalesce(u.email, '')
from auth.users u on conflict (id) do nothing;

-- Copy usernames chosen at sign-up, oldest account first, skipping invalid or taken ones.
with wanted as (
  select distinct on (lower(u.raw_user_meta_data->>'username')) u.id, lower(u.raw_user_meta_data->>'username') as name
  from auth.users u
  where lower(u.raw_user_meta_data->>'username') ~ '^[a-z0-9_]{3,20}$'
  order by lower(u.raw_user_meta_data->>'username'), u.created_at
)
update public.profiles p set username = w.name from wanted w
where p.id = w.id and p.username is null
  and not exists (select 1 from public.profiles o where lower(o.username) = w.name);

-- If this line fails, two profiles already share a username: change one, then run again.
create unique index if not exists profiles_username_unique on public.profiles (lower(username));

create or replace function public.is_username_available(candidate text) returns boolean
language sql security definer stable set search_path = public as $$
  select not exists (select 1 from profiles where lower(username) = lower(btrim(candidate)));
$$;
grant execute on function public.is_username_available(text) to anon, authenticated;
