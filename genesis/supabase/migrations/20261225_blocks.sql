-- Genesis: blocking. Run after 20261223_friends.sql. Safe to re-run.
create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocked) on public.blocks to authenticated;
drop policy if exists "blocks mine" on public.blocks;
create policy "blocks mine" on public.blocks for all to authenticated using (auth.uid() = blocker) with check (auth.uid() = blocker);

-- Blocking ends the friendship (which also stops private messages).
create or replace function public.block_apply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where (requester = new.blocker and addressee = new.blocked) or (requester = new.blocked and addressee = new.blocker);
  return new;
end $$;
drop trigger if exists block_apply on public.blocks;
create trigger block_apply after insert on public.blocks for each row execute function public.block_apply();

-- No new friend request either way while a block stands.
create or replace function public.block_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from blocks b where (b.blocker = new.requester and b.blocked = new.addressee) or (b.blocker = new.addressee and b.blocked = new.requester)) then
    raise exception 'Blocked';
  end if;
  return new;
end $$;
drop trigger if exists block_guard on public.friendships;
create trigger block_guard before insert on public.friendships for each row execute function public.block_guard();
revoke execute on function public.block_apply() from public, anon, authenticated;
revoke execute on function public.block_guard() from public, anon, authenticated;
