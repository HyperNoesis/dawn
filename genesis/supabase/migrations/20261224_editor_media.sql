-- Step 4.17: private storage for editor media. Safe to re-run.
-- Limits: 50 MB per file, about 500 MB per person (can overshoot by the files uploading at that moment).
insert into storage.buckets (id, name, public, file_size_limit)
values ('editor-media', 'editor-media', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

-- A function, because a storage.objects policy cannot query storage.objects itself (it would recurse).
create or replace function public.editor_media_has_room()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select coalesce(sum((metadata->>'size')::bigint), 0) < 524288000 and count(*) < 2000
  from storage.objects
  where bucket_id = 'editor-media' and (storage.foldername(name))[1] = auth.uid()::text;
$$;
revoke execute on function public.editor_media_has_room() from public, anon;
grant execute on function public.editor_media_has_room() to authenticated;

drop policy if exists "editor media read own" on storage.objects;
create policy "editor media read own" on storage.objects for select to authenticated
  using (bucket_id = 'editor-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "editor media add own" on storage.objects;
create policy "editor media add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'editor-media' and (storage.foldername(name))[1] = auth.uid()::text and public.editor_media_has_room());
drop policy if exists "editor media delete own" on storage.objects;
create policy "editor media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'editor-media' and (storage.foldername(name))[1] = auth.uid()::text);
