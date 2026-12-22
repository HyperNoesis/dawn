-- Genesis: friends. Run once in Supabase > SQL Editor, after 20261206_username.sql. Safe to re-run.
create table if not exists public.friendships (
  requester uuid not null references auth.users(id) on delete cascade,
  addressee uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  hidden boolean not null default false,          -- requester cancelled after being declined
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index if not exists friendships_one_per_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
-- No direct access: everything goes through the functions below, which only ever act for the signed-in user.
alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;

create or replace function public.friend_request(p_other uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); f public.friendships;
begin
  if me is null then raise exception 'Authentication required'; end if;
  if p_other = me then return 'self'; end if;
  if not exists (select 1 from auth.users where id = p_other) then return 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtext(least(me, p_other)::text || greatest(me, p_other)::text));
  select * into f from friendships where (requester = me and addressee = p_other) or (requester = p_other and addressee = me);
  if found then
    if f.status <> 'accepted' and f.addressee = me then
      update friendships set status = 'accepted', hidden = false where requester = p_other and addressee = me;
      return 'friends';
    end if;
    if f.requester = me and f.hidden then update friendships set hidden = false where requester = me and addressee = p_other; return 'sent'; end if;
    return 'already';
  end if;
  if (select count(*) from friendships where requester = me and status <> 'accepted') >= 30 then return 'limit'; end if;
  insert into friendships (requester, addressee) values (me, p_other);
  return 'sent';
end $$;

create or replace function public.friend_add(p_username text) returns text
language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into other from profiles where lower(username) = lower(btrim(p_username)) limit 1;
  if other is null then return 'not_found'; end if;
  return friend_request(other);
end $$;

create or replace function public.friend_accept(p_other uuid) returns void
language sql security definer set search_path = public as $$
  update friendships set status = 'accepted' where requester = p_other and addressee = auth.uid() and status = 'pending';
$$;

-- Decline, cancel or unfriend. A decline is remembered so the same person cannot keep asking.
create or replace function public.friend_remove(p_other uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update friendships set status = 'declined' where requester = p_other and addressee = me and status = 'pending';
  if found then return; end if;
  update friendships set hidden = true where requester = me and addressee = p_other and status = 'declined';
  delete from friendships where (status = 'accepted' and ((requester = me and addressee = p_other) or (requester = p_other and addressee = me)))
    or (status = 'pending' and requester = me and addressee = p_other);
end $$;

-- Names and usernames only, never emails.
create or replace function public.friend_list() returns table (other_id uuid, name text, username text, state text)
language sql security definer stable set search_path = public as $$
  select p.id, p.name, p.username,
    case when f.status = 'accepted' then 'friend' when f.requester = auth.uid() then 'outgoing' else 'incoming' end
  from friendships f join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where (f.requester = auth.uid() and not f.hidden) or (f.addressee = auth.uid() and f.status <> 'declined')
  order by f.created_at desc;
$$;

revoke execute on function public.friend_request(uuid), public.friend_add(text), public.friend_accept(uuid), public.friend_remove(uuid), public.friend_list() from public, anon;
grant execute on function public.friend_request(uuid), public.friend_add(text), public.friend_accept(uuid), public.friend_remove(uuid), public.friend_list() to authenticated;
