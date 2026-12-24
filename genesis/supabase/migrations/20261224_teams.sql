-- F612/F613/F617 teams, roles, shared brand files. Applied to the project on 24 Dec 2026.
create table if not exists public.teams (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 1 and 60), invite uuid not null default gen_random_uuid(), owner uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.team_members (team_id uuid not null references public.teams(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, role text not null default 'viewer' check (role in ('owner','editor','viewer')), label text not null default '', primary key (team_id, user_id));
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
create or replace function public.team_role(t uuid) returns text language sql security definer set search_path = public stable as $$ select role from team_members where team_id = t and user_id = auth.uid() $$;
drop policy if exists "members see team" on public.teams;
create policy "members see team" on public.teams for select using (public.team_role(id) is not null);
drop policy if exists "owner deletes team" on public.teams;
create policy "owner deletes team" on public.teams for delete using (owner = auth.uid());
drop policy if exists "members see members" on public.team_members;
create policy "members see members" on public.team_members for select using (public.team_role(team_id) is not null);
drop policy if exists "owner changes roles" on public.team_members;
create policy "owner changes roles" on public.team_members for update using (public.team_role(team_id) = 'owner' and user_id <> auth.uid()) with check (role in ('editor','viewer'));
drop policy if exists "leave or remove" on public.team_members;
create policy "leave or remove" on public.team_members for delete using ((public.team_role(team_id) = 'owner' and user_id <> auth.uid()) or (user_id = auth.uid() and role <> 'owner'));
create or replace function public.create_team(team_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into teams (name, owner) values (trim(team_name), auth.uid()) returning id into t;
  insert into team_members values (t, auth.uid(), 'owner', coalesce(auth.jwt()->>'email', ''));
  return t; end $$;
create or replace function public.join_team(code uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into t from teams where invite = code;
  if t is null then raise exception 'That invite is not valid'; end if;
  insert into team_members values (t, auth.uid(), 'viewer', coalesce(auth.jwt()->>'email', '')) on conflict do nothing;
  return t; end $$;
revoke execute on function public.create_team(text), public.join_team(uuid) from public, anon;
grant execute on function public.create_team(text), public.join_team(uuid) to authenticated;
insert into storage.buckets (id, name, public, file_size_limit) values ('team', 'team', false, 20971520) on conflict (id) do nothing;
drop policy if exists "team files read" on storage.objects;
create policy "team files read" on storage.objects for select to authenticated using (bucket_id = 'team' and public.team_role(((storage.foldername(name))[1])::uuid) is not null);
drop policy if exists "team files add" on storage.objects;
create policy "team files add" on storage.objects for insert to authenticated with check (bucket_id = 'team' and public.team_role(((storage.foldername(name))[1])::uuid) in ('owner','editor'));
drop policy if exists "team files remove" on storage.objects;
create policy "team files remove" on storage.objects for delete to authenticated using (bucket_id = 'team' and public.team_role(((storage.foldername(name))[1])::uuid) in ('owner','editor'));
