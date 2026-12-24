-- Rejuvini AI: one private row per person (chats and remembered facts), readable and writable only by them.
create table if not exists public.rejuvini_data (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 1500000),
  updated_at timestamptz not null default now()
);
alter table public.rejuvini_data enable row level security;
create policy "own rejuvini data" on public.rejuvini_data for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.rejuvini_data from anon;
