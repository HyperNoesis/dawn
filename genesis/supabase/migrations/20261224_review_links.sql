-- F614 review links. Run once in Supabase > SQL Editor. Safe to re-run.
create table if not exists public.review_links (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  path text not null, created_at timestamptz not null default now()
);
create table if not exists public.review_comments (
  id bigint generated always as identity primary key,
  link_id uuid not null references public.review_links(id) on delete cascade,
  at_seconds numeric not null check (at_seconds >= 0),
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.review_links enable row level security;
alter table public.review_comments enable row level security;
drop policy if exists "owner manages links" on public.review_links;
create policy "owner manages links" on public.review_links for all using (auth.uid() = owner)
  with check (auth.uid() = owner and path like auth.uid()::text || '/%');
drop policy if exists "owner manages comments" on public.review_comments;
create policy "owner manages comments" on public.review_comments for all
  using (exists (select 1 from public.review_links l where l.id = link_id and l.owner = auth.uid()));

-- Visitors have no table access. They can only reach one link, and only if they know its id.
create or replace function public.get_review(link uuid) returns json language sql security definer set search_path = public stable as $$
  select json_build_object('title', l.title, 'path', l.path, 'comments', coalesce((select json_agg(json_build_object('at', c.at_seconds, 'name', c.name, 'body', c.body) order by c.at_seconds) from review_comments c where c.link_id = l.id), '[]'::json))
  from review_links l where l.id = link $$;
create or replace function public.add_review_comment(link uuid, at_s numeric, who text, what text) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from review_comments where link_id = link) >= 200 then raise exception 'This review is full'; end if;
  insert into review_comments (link_id, at_seconds, name, body) values (link, at_s, trim(who), trim(what));
end $$;
grant execute on function public.get_review(uuid), public.add_review_comment(uuid, numeric, text, text) to anon, authenticated;

-- Videos: public to anyone holding the long random address; only the owner can upload or delete, in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('reviews', 'reviews', true, 52428800, array['video/mp4','video/webm','video/quicktime']) on conflict (id) do nothing;
drop policy if exists "review upload own folder" on storage.objects;
create policy "review upload own folder" on storage.objects for insert to authenticated with check (bucket_id = 'reviews' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "review read own folder" on storage.objects;
create policy "review read own folder" on storage.objects for select to authenticated using (bucket_id = 'reviews' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "review delete own folder" on storage.objects;
create policy "review delete own folder" on storage.objects for delete to authenticated using (bucket_id = 'reviews' and (storage.foldername(name))[1] = auth.uid()::text);
