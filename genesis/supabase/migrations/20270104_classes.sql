-- Genesis Classroom 2.1: classes and rosters. Safe to re-run. Students join only through join_class().
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  section text not null default '' check (char_length(section) <= 40),
  owner uuid not null references auth.users(id) on delete cascade,
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create table if not exists public.class_join_log (user_id uuid not null references auth.users(id) on delete cascade, at timestamptz not null default now());

create or replace function public.class_role(cid uuid) returns text
language sql stable security definer set search_path = public as
$$ select role from class_members where class_id = cid and user_id = auth.uid() $$;

create or replace function public.create_class(class_name text, class_section text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select count(*) from classes where owner = auth.uid()) >= 50 then raise exception 'Class limit reached'; end if;
  insert into classes (name, section, owner) values (btrim(class_name), btrim(coalesce(class_section, '')), auth.uid()) returning id into cid;
  insert into class_members (class_id, user_id, role) values (cid, auth.uid(), 'teacher');
  return cid;
end $$;

-- null = wrong code (not an error, so the attempt stays counted).
create or replace function public.join_class(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1));
  delete from class_join_log where user_id = auth.uid() and at < now() - interval '10 minutes';
  if (select count(*) from class_join_log where user_id = auth.uid()) >= 20 then raise exception 'Too many tries. Wait a few minutes.'; end if;
  insert into class_join_log (user_id) values (auth.uid());
  select id into cid from classes where join_code = lower(btrim(code)) and not archived;
  if cid is not null then
    insert into class_members (class_id, user_id, role) values (cid, auth.uid(), 'student') on conflict do nothing;
  end if;
  return cid;
end $$;

create or replace function public.reset_class_code(cid uuid) returns void
language sql security definer set search_path = public as
$$ update classes set join_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) where id = cid and owner = auth.uid() $$;

create or replace function public.class_roster(cid uuid) returns table (user_id uuid, name text, role text)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(split_part(p.name, '@', 1), ''), 'Member'), m.role
  from class_members m left join profiles p on p.id = m.user_id
  where m.class_id = cid and class_role(cid) is not null
  order by m.role desc, 2
$$;

alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.class_join_log enable row level security;
revoke all on public.classes, public.class_members, public.class_join_log from anon, authenticated;
grant select on public.classes to authenticated;
grant update (name, section, archived) on public.classes to authenticated;
grant select, delete on public.class_members to authenticated;

drop policy if exists "class read" on public.classes;
create policy "class read" on public.classes for select to authenticated using (class_role(id) is not null);
drop policy if exists "class owner edits" on public.classes;
create policy "class owner edits" on public.classes for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "member read" on public.class_members;
create policy "member read" on public.class_members for select to authenticated using (user_id = auth.uid() or class_role(class_id) = 'teacher');
drop policy if exists "leave or remove" on public.class_members;
create policy "leave or remove" on public.class_members for delete to authenticated
  using (role = 'student' and (user_id = auth.uid() or class_role(class_id) = 'teacher'));

revoke execute on function public.class_role(uuid), public.create_class(text, text), public.join_class(text), public.reset_class_code(uuid), public.class_roster(uuid) from public, anon;
grant execute on function public.class_role(uuid), public.create_class(text, text), public.join_class(text), public.reset_class_code(uuid), public.class_roster(uuid) to authenticated;
