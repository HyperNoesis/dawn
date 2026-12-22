-- Lets the game server save without the service-role key. Only the SHA-256 of its secret is stored.
-- After applying: insert into district_private.state_key (id, hash) values (1, sha256(convert_to('<DISTRICT_STATE_SECRET>', 'UTF8')));
create schema if not exists district_private;
revoke all on schema district_private from anon, authenticated;
create table if not exists district_private.state_key (id int primary key, hash bytea not null);

create or replace function public.district_state_load(p_secret text)
returns table(data jsonb, version bigint) language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from district_private.state_key k where k.hash = sha256(convert_to(p_secret, 'UTF8'))) then raise exception 'not allowed'; end if;
  return query select s.data, s.version from public.game_state s where s.id = 'district';
end $$;

create or replace function public.district_state_save(p_secret text, p_version bigint, p_data jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from district_private.state_key k where k.hash = sha256(convert_to(p_secret, 'UTF8'))) then raise exception 'not allowed'; end if;
  if p_version = 0 then
    insert into public.game_state (id, data, version) values ('district', p_data, 1) on conflict (id) do nothing;
  else
    update public.game_state set data = p_data, version = p_version + 1, updated_at = now() where id = 'district' and version = p_version;
  end if;
  return found;
end $$;
