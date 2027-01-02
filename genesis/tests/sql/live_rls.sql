-- Two users try to get at the live tables. Run on a throwaway database with auth.users(id) and the Supabase roles.
\set ON_ERROR_STOP on
do $$
declare who text; q text;
begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach q in array array[
      'select * from public.live_sessions', 'select * from public.live_participants', 'select * from public.live_messages',
      'update public.live_participants set role = ''host'', state = ''admitted''',
      'insert into public.live_messages (session_id, sender, name, body) values (gen_random_uuid(), gen_random_uuid(), ''x'', ''x'')',
      'delete from public.live_sessions'] loop
      execute format('set local role %I', who);
      begin
        execute q;
        raise exception 'LEAK: % could run %', who, q;
      exception when insufficient_privilege then null;
      end;
      reset role;
    end loop;
  end loop;
  raise notice 'PASS live tables are closed to browsers';
end $$;
