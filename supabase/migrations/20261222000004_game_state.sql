-- Durable server snapshot. RLS on with no policies: only the service role can access it.
create table if not exists public.game_state (
  id text primary key,
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.game_state enable row level security;
revoke all on public.game_state from anon, authenticated;
