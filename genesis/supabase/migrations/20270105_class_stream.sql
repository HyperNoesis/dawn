-- Classroom 2.2-2.4: stream, class calls, adults only. Run after 20270103 and 20270104. Safe to re-run.
alter table public.classes add column if not exists students_can_post boolean not null default false;
alter table public.classes add column if not exists live_at timestamptz;
alter table public.classes add column if not exists live_code text not null unique default 'class-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 14);
alter table public.live_sessions add column if not exists class_id uuid references public.classes(id) on delete cascade;
grant update (students_can_post, live_at) on public.classes to authenticated;
grant select on public.class_members to service_role;

-- Until guardian consent exists (Nigeria Data Protection Act s.31), classes are for adults.
create table if not exists public.class_adults (user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade, at timestamptz not null default now());
alter table public.class_adults enable row level security;
revoke all on public.class_adults from anon, authenticated;
grant select, insert on public.class_adults to authenticated;
drop policy if exists "own age" on public.class_adults;
create policy "own age" on public.class_adults for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create or replace function public.class_adults_only() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from class_adults where user_id = new.user_id) then raise exception 'Confirm you are 18 or older first'; end if;
  return new;
end $$;
drop trigger if exists adults_only on public.class_members;
create trigger adults_only before insert on public.class_members for each row execute function public.class_adults_only();

create or replace function public.can_post(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from classes c where c.id = cid and not c.archived and (class_role(cid) = 'teacher' or (class_role(cid) = 'student' and c.students_can_post))) $$;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  link text check (link ~ '^https://' and char_length(link) <= 500),
  file_path text check (file_path like class_id::text || '/%'),
  file_name text check (char_length(file_name) <= 200),
  created_at timestamptz not null default now()
);
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create or replace function public.post_class(pid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select class_id from posts where id = pid $$;

alter table public.posts enable row level security;
alter table public.post_comments enable row level security;
revoke all on public.posts, public.post_comments from anon, authenticated;
grant select, delete on public.posts, public.post_comments to authenticated;
grant insert (class_id, body, link, file_path, file_name) on public.posts to authenticated;
grant insert (post_id, body) on public.post_comments to authenticated;
drop policy if exists "read" on public.posts;
create policy "read" on public.posts for select to authenticated using (class_role(class_id) is not null);
drop policy if exists "write" on public.posts;
create policy "write" on public.posts for insert to authenticated with check (author = auth.uid() and can_post(class_id));
drop policy if exists "delete" on public.posts;
create policy "delete" on public.posts for delete to authenticated using (class_role(class_id) = 'teacher' or (author = auth.uid() and class_role(class_id) is not null));
drop policy if exists "read" on public.post_comments;
create policy "read" on public.post_comments for select to authenticated using (class_role(post_class(post_id)) is not null);
drop policy if exists "write" on public.post_comments;
create policy "write" on public.post_comments for insert to authenticated with check (author = auth.uid() and class_role(post_class(post_id)) is not null);
drop policy if exists "delete" on public.post_comments;
create policy "delete" on public.post_comments for delete to authenticated using (class_role(post_class(post_id)) = 'teacher' or (author = auth.uid() and class_role(post_class(post_id)) is not null));

-- The class call belongs to the teacher, even when a student arrives first.
create or replace function public.class_live(cid uuid) returns text language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  select * into c from classes where id = cid and not archived;
  if c.id is null or class_role(cid) is null then return null; end if;
  insert into live_sessions (code, host, waiting_room, class_id) values (c.live_code, c.owner, false, c.id) on conflict (code) do nothing;
  return c.live_code;
end $$;
revoke execute on function public.can_post(uuid), public.post_class(uuid), public.class_live(uuid) from public, anon;
grant execute on function public.can_post(uuid), public.post_class(uuid), public.class_live(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit) values ('class', 'class', false, 20971520) on conflict (id) do nothing;
drop policy if exists "class files read" on storage.objects;
create policy "class files read" on storage.objects for select to authenticated using (bucket_id = 'class' and public.class_role(((storage.foldername(name))[1])::uuid) is not null);
drop policy if exists "class files add" on storage.objects;
create policy "class files add" on storage.objects for insert to authenticated with check (bucket_id = 'class' and public.can_post(((storage.foldername(name))[1])::uuid));
