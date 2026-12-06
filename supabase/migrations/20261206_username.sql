-- Usernames (v1.15). Run once in the Supabase SQL editor (Project > SQL Editor > New query). Safe to re-run.
-- The sign-up page works WITHOUT this (the username is kept in the account's metadata and the page skips the live availability check),
-- but run it to make usernames unique, reserved-word safe, and searchable in the profiles table.

alter table public.profiles add column if not exists username text;

-- one lowercase username per person, case-insensitive
create unique index if not exists profiles_username_lower_key on public.profiles (lower(username)) where username is not null;

-- 3-24 characters: letters, numbers, dots, underscores; must start and end with a letter or number; no two dots in a row
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or (username = lower(username) and username ~ '^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$' and username !~ '\.\.'));

-- Is this username free (and allowed)? Callable before sign-up, so it is open to the anon role. It only ever answers yes or no.
create or replace function public.is_username_available(candidate text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(candidate, '') ~ '^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$'
     and candidate !~ '\.\.'
     and candidate <> all (array['admin','administrator','genesis','support','help','root','api','www','mail','staff','team','owner','official','studio','settings','login','signin','signup','auth','home','null','undefined','me','you'])
     and not exists (select 1 from public.profiles p where lower(p.username) = lower(candidate));
$$;
revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- New accounts: copy the username from the sign-up metadata. If it is somehow taken or invalid, the account is still created (without it).
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  display text := coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1));
  uname text := lower(nullif(trim(new.raw_user_meta_data->>'username'), ''));
begin
  begin
    insert into public.profiles (id, name, email, username) values (new.id, display, new.email, uname) on conflict (id) do nothing;
  exception when unique_violation or check_violation then
    insert into public.profiles (id, name, email) values (new.id, display, new.email) on conflict (id) do nothing;
  end;
  return new;
end; $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
