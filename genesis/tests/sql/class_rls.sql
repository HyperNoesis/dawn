-- Teacher a, student b, outsider c. Throwaway database with the Supabase roles, auth.uid() and profiles.
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', true);
do $$
declare cid uuid; code text; a text := '00000000-0000-0000-0000-00000000000a'; b text := '00000000-0000-0000-0000-00000000000b'; c text := '00000000-0000-0000-0000-00000000000c'; n int;
begin
  cid := create_class('Biology', 'A');
  select join_code into code from classes where id = cid;
  perform set_config('test.uid', c, true);
  assert (select count(*) from classes) = 0, 'outsider sees a class';
  assert (select count(*) from class_roster(cid)) = 0, 'outsider sees the roster';
  assert join_class('nope') is null;
  begin insert into class_members values (cid, c::uuid, 'teacher'); raise exception 'LEAK: self insert'; exception when insufficient_privilege then null; end;
  perform set_config('test.uid', b, true);
  assert join_class(upper(code)) = cid;
  assert (select count(*) from class_roster(cid)) = 2;
  update classes set name = 'hacked' where id = cid; get diagnostics n = row_count; assert n = 0, 'student renamed';
  delete from class_members where user_id = a::uuid; get diagnostics n = row_count; assert n = 0, 'student removed the teacher';
  perform reset_class_code(cid); assert (select join_code from classes where id = cid) = code, 'student reset the code';
  perform set_config('test.uid', a, true);
  update classes set archived = true where id = cid;
  delete from class_members where class_id = cid and user_id = b::uuid; get diagnostics n = row_count; assert n = 1, 'teacher cannot remove';
  perform set_config('test.uid', b, true);
  assert join_class(code) is null, 'joined an archived class';
  assert (select count(*) from classes) = 0, 'removed student still sees it';
  raise notice 'PASS class access rules';
end $$;
rollback;
