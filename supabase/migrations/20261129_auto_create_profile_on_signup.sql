-- Already applied to project fjeutowxlscqgjcobqmd on 2026-11-29. Kept here so the repo matches the database.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end; $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles (id, name, email) select u.id, coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1)), u.email from auth.users u on conflict (id) do nothing;
