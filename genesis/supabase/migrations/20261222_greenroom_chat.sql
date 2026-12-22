-- Genesis: the Me page chat room. Run once in Supabase > SQL Editor. Safe to re-run.
create table if not exists public.greenroom_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default 'Creator',
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists greenroom_messages_user_time on public.greenroom_messages (user_id, created_at);
create table if not exists public.greenroom_reports (
  message_id bigint not null references public.greenroom_messages(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, reporter_id)
);
alter table public.greenroom_messages enable row level security;
alter table public.greenroom_reports enable row level security;

-- Clients may send only the text; the server decides who wrote it and when.
revoke all on public.greenroom_messages, public.greenroom_reports from anon, authenticated;
grant select, delete on public.greenroom_messages to authenticated;
grant insert (body) on public.greenroom_messages to authenticated;
grant insert (message_id) on public.greenroom_reports to authenticated;

drop policy if exists "greenroom read" on public.greenroom_messages;
create policy "greenroom read" on public.greenroom_messages for select to authenticated using (true);
drop policy if exists "greenroom send" on public.greenroom_messages;
create policy "greenroom send" on public.greenroom_messages for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "greenroom delete own" on public.greenroom_messages;
create policy "greenroom delete own" on public.greenroom_messages for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "greenroom report" on public.greenroom_reports;
create policy "greenroom report" on public.greenroom_reports for insert to authenticated with check (auth.uid() = reporter_id);

create or replace function public.greenroom_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.greenroom_messages where user_id = new.user_id and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Slow down';
  end if;
  new.author_name := coalesce((select left(nullif(btrim(p.name), ''), 60) from public.profiles p where p.id = new.user_id), 'Creator');
  return new;
end $$;
revoke execute on function public.greenroom_stamp() from public, anon, authenticated;
drop trigger if exists greenroom_stamp on public.greenroom_messages;
create trigger greenroom_stamp before insert on public.greenroom_messages for each row execute function public.greenroom_stamp();
