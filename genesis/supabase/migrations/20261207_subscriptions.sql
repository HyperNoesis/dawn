-- Genesis — subscriptions (manual naira transfer flow)
-- Run once in Supabase > SQL Editor. Safe to re-run.
-- Users can ASK for a plan and READ their own plan. They can never grant themselves one:
-- only you (SQL editor / service role) can write to public.subscriptions.

create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('pro')),
  period text not null check (period in ('week','month')),
  amount_ngn integer not null check (amount_ngn > 0),
  ref text not null unique,
  status text not null default 'pending' check (status = 'pending'),
  created_at timestamptz not null default now()
);

alter table public.subscription_requests enable row level security;

drop policy if exists "requests insert own" on public.subscription_requests;
create policy "requests insert own"
  on public.subscription_requests for insert
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "requests read own" on public.subscription_requests;
create policy "requests read own"
  on public.subscription_requests for select
  using (auth.uid() = user_id);

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free',
  period text,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions read own" on public.subscriptions;
create policy "subscriptions read own"
  on public.subscriptions for select
  using (auth.uid() = user_id);
-- No insert/update/delete policy on purpose: clients cannot change plans.

-- YOU run this after you see the money. Example:
--   select public.activate_by_ref('GEN-K7M2P');
-- Adds 7 days (week) or 30 days (month) from now, or from the current expiry if still active.
create or replace function public.activate_by_ref(p_ref text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare r public.subscription_requests;
        base timestamptz;
        days int;
begin
  select * into r from public.subscription_requests where ref = upper(trim(p_ref));
  if not found then raise exception 'No request with reference %', p_ref; end if;
  days := case r.period when 'week' then 7 else 30 end;
  select greatest(now(), coalesce((select expires_at from public.subscriptions where user_id = r.user_id), now())) into base;
  insert into public.subscriptions (user_id, plan, period, expires_at, updated_at)
  values (r.user_id, r.plan, r.period, base + make_interval(days => days), now())
  on conflict (user_id) do update
    set plan = excluded.plan, period = excluded.period, expires_at = excluded.expires_at, updated_at = now();
  return 'Activated ' || r.plan || ' for ' || days || ' days';
end;
$$;

revoke all on function public.activate_by_ref(text) from public, anon, authenticated;
