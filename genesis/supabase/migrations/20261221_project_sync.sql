-- Step 4.1 F024: cloud project sync (project files only, not media).
-- Run once in the Supabase SQL editor. Safe to re-run.
-- One row per project per user. `rev` goes up by one on every successful save; the app saves with
-- "where rev = the revision I last saw", so two devices can never silently overwrite each other.
-- Media (video, audio, images) is NOT stored here: a project opened on another device shows its
-- media as missing until Phase 4 media sync exists. Deleting is soft (deleted = true) so other
-- devices learn about it; the account deletion function removes everything through the cascade.

create table if not exists public.editor_projects (
  user_id    uuid    not null references auth.users(id) on delete cascade,
  project_id text    not null check (length(project_id) between 1 and 80),
  name       text    not null default '',
  rev        integer not null default 1 check (rev >= 1),
  doc        jsonb,
  deleted    boolean not null default false,
  size       integer not null default 0 check (size >= 0 and size <= 5242880),   -- 5 MB per project file
  device     text,
  updated_at timestamptz not null default now(),
  primary key (user_id, project_id)
);

alter table public.editor_projects enable row level security;

drop policy if exists "editor projects are owner-only" on public.editor_projects;
create policy "editor projects are owner-only"
  on public.editor_projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- The `size` column is reported by the app, so also check the stored file and name themselves.
-- jsonb text adds spaces, hence 8 MB here for a 5 MB project file.
alter table public.editor_projects drop constraint if exists editor_projects_doc_size;
alter table public.editor_projects add constraint editor_projects_doc_size
  check (doc is null or octet_length(doc::text) <= 8388608);
alter table public.editor_projects drop constraint if exists editor_projects_name_length;
alter table public.editor_projects add constraint editor_projects_name_length
  check (length(name) <= 300);

-- Cost guard: at most 200 live projects per person. Deleted markers do not use up a place,
-- but all rows together stop at 1000.
create or replace function public.editor_projects_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not new.deleted and (select count(*) from public.editor_projects where user_id = new.user_id and not deleted) >= 200 then
    raise exception 'Project limit reached (200). Delete some projects first.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.editor_projects where user_id = new.user_id) >= 1000 then
    raise exception 'Too many deleted projects are still stored. Contact support.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists editor_projects_limit_trg on public.editor_projects;
create trigger editor_projects_limit_trg
  before insert on public.editor_projects
  for each row execute function public.editor_projects_limit();

drop trigger if exists editor_projects_revive_trg on public.editor_projects;
create trigger editor_projects_revive_trg
  before update on public.editor_projects
  for each row when (old.deleted and not new.deleted)
  execute function public.editor_projects_limit();

create index if not exists editor_projects_user_updated on public.editor_projects (user_id, updated_at desc);
