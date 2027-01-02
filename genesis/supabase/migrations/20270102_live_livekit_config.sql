-- Genesis Live step 0.4: the LiveKit credentials live in Supabase Vault. Only server code (service_role) may read them.
-- The values are stored with vault.create_secret() outside this repository; never write them in a file.
create or replace function public.livekit_config()
returns table (name text, value text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, s.decrypted_secret
  from vault.decrypted_secrets s
  where s.name in ('LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET')
$$;

revoke all on function public.livekit_config() from public, anon, authenticated;
grant execute on function public.livekit_config() to service_role;
