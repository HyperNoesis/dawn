-- F567 creator template submissions with owner moderation. Needs public.is_admin() (20261129_owner_admin_user_list.sql).
create table if not exists public.template_submissions (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  code text not null check (char_length(code) <= 60000 and code ~ '^[A-Za-z0-9_-]+$'),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now());
alter table public.template_submissions enable row level security;
revoke all on public.template_submissions from anon, authenticated;
grant select on public.template_submissions to anon, authenticated;
grant insert (name, code), update (status), delete on public.template_submissions to authenticated;
drop policy if exists "read approved" on public.template_submissions;
create policy "read approved" on public.template_submissions for select to anon using (status = 'approved');
drop policy if exists "read approved own or admin" on public.template_submissions;
create policy "read approved own or admin" on public.template_submissions for select to authenticated using (status = 'approved' or author = auth.uid() or public.is_admin());
drop policy if exists "submit pending" on public.template_submissions;
create policy "submit pending" on public.template_submissions for insert to authenticated with check (author = auth.uid() and status = 'pending');
drop policy if exists "admin moderates" on public.template_submissions;
create policy "admin moderates" on public.template_submissions for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "remove own or admin" on public.template_submissions;
create policy "remove own or admin" on public.template_submissions for delete to authenticated using (author = auth.uid() or public.is_admin());
create or replace function public.limit_pending_templates() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from template_submissions where author = new.author and status = 'pending') >= 5 then raise exception 'You already have 5 templates waiting for review'; end if;
  return new; end $$;
drop trigger if exists limit_pending_templates on public.template_submissions;
create trigger limit_pending_templates before insert on public.template_submissions for each row execute function public.limit_pending_templates();
