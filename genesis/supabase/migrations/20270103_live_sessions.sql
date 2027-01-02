-- Genesis Live Phase 1 (plan 5.6): calls, who is in them, and saved chat. Safe to re-run.
-- Only the live-token function (service_role) touches these. RLS is on with no policy, so browsers get nothing.
create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 6 and 48),
  host uuid not null references auth.users(id) on delete cascade,
  status text not null default 'live' check (status in ('live', 'ended')),
  waiting_room boolean not null default true,
  locked boolean not null default false,
  chat_off boolean not null default false,
  active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists public.live_participants (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'attendee' check (role in ('host', 'cohost', 'presenter', 'attendee')),
  state text not null default 'waiting' check (state in ('waiting', 'admitted', 'removed')),
  primary key (session_id, user_id)
);
create table if not exists public.live_messages (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  sender uuid not null references auth.users(id) on delete cascade,
  name text not null,
  recipient uuid references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists live_messages_session on public.live_messages (session_id, id desc);

alter table public.live_sessions enable row level security;
alter table public.live_participants enable row level security;
alter table public.live_messages enable row level security;
revoke all on public.live_sessions, public.live_participants, public.live_messages from anon, authenticated;
grant all on public.live_sessions, public.live_participants, public.live_messages to service_role;
