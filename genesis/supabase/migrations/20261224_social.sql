-- Genesis: profile photos other people can see, and private messages between friends. Safe to re-run.
-- Photos: one public JPEG per person at avatars/<user id>.jpg. Only its owner can write or delete it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/jpeg'])
on conflict (id) do nothing;
drop policy if exists "avatar read own" on storage.objects;
create policy "avatar read own" on storage.objects for select to authenticated using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists "avatar add own" on storage.objects;
create policy "avatar add own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists "avatar change own" on storage.objects;
create policy "avatar change own" on storage.objects for update to authenticated using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists "avatar delete own" on storage.objects;
create policy "avatar delete own" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

create table if not exists public.direct_messages (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index if not exists direct_messages_pair on public.direct_messages (sender, recipient, id desc);
create index if not exists direct_messages_inbox on public.direct_messages (recipient, id desc);
alter table public.direct_messages enable row level security;
revoke all on public.direct_messages from anon, authenticated;
grant select, delete on public.direct_messages to authenticated;
grant insert (recipient, body) on public.direct_messages to authenticated;
drop policy if exists "dm read mine" on public.direct_messages;
create policy "dm read mine" on public.direct_messages for select to authenticated using (auth.uid() in (sender, recipient));
drop policy if exists "dm send" on public.direct_messages;
create policy "dm send" on public.direct_messages for insert to authenticated with check (auth.uid() = sender);
drop policy if exists "dm delete sent" on public.direct_messages;
create policy "dm delete sent" on public.direct_messages for delete to authenticated using (auth.uid() = sender);

-- The server decides who sent it and when, and only friends can write to each other.
create or replace function public.dm_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sender := auth.uid();
  new.created_at := now();
  if not exists (select 1 from friendships f where f.status = 'accepted'
      and ((f.requester = new.sender and f.addressee = new.recipient) or (f.requester = new.recipient and f.addressee = new.sender))) then
    raise exception 'Not friends';
  end if;
  perform pg_advisory_xact_lock(hashtext(new.sender::text));
  if (select count(*) from direct_messages where sender = new.sender and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down';
  end if;
  return new;
end $$;
revoke execute on function public.dm_stamp() from public, anon, authenticated;
drop trigger if exists dm_stamp on public.direct_messages;
create trigger dm_stamp before insert on public.direct_messages for each row execute function public.dm_stamp();
