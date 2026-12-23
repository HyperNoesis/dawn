-- Card / transfer / mobile money payments. Run once in Supabase > SQL Editor, after 20261207_subscriptions.sql. Safe to re-run.
create table if not exists public.payments (
  tx_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('pro','studio')),
  period text not null check (period in ('week','month','year')),
  currency text not null,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists "payments read own" on public.payments;
create policy "payments read own" on public.payments for select using (auth.uid() = user_id);

-- Called only by the payments edge function (service role). One transaction grants once.
create or replace function public.grant_plan(p_user uuid, p_plan text, p_period text, p_tx text, p_currency text, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
declare base timestamptz;
        days int := case p_period when 'week' then 7 when 'year' then 365 else 30 end;
begin
  insert into public.payments (tx_id, user_id, plan, period, currency, amount)
  values (p_tx, p_user, p_plan, p_period, p_currency, p_amount) on conflict (tx_id) do nothing;
  if not found then return; end if;
  -- time left on the same plan is kept; changing plan starts from now
  select greatest(now(), coalesce((select expires_at from public.subscriptions where user_id = p_user and plan = p_plan), now())) into base;
  insert into public.subscriptions (user_id, plan, period, expires_at, updated_at)
  values (p_user, p_plan, p_period, base + make_interval(days => days), now())
  on conflict (user_id) do update set plan = excluded.plan, period = excluded.period, expires_at = excluded.expires_at, updated_at = now();
end;
$$;
revoke all on function public.grant_plan(uuid,text,text,text,text,numeric) from public, anon, authenticated;
