-- Already applied to project fjeutowxlscqgjcobqmd on 2026-11-29. Owner-only user list for admin.html.
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.admins where user_id = auth.uid()); $$;
create or replace function public.admin_list_users() returns table (id uuid, name text, email text, created_at timestamptz, last_sign_in_at timestamptz, email_confirmed boolean, recordings bigint)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from public.admins a where a.user_id = auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select u.id, coalesce(p.name, split_part(u.email,'@',1)), u.email::text, u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null),
    (select count(*) from public.recordings r where r.user_id = u.id) from auth.users u left join public.profiles p on p.id = u.id order by u.created_at desc;
end; $$;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
-- To add another admin: insert into public.admins (user_id) select id from auth.users where lower(email) = 'someone@example.com';
