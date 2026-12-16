-- Run with supabase/tests/run.sh (local Supabase DB, rolled-back transaction, diffed against the .expected snapshot).
-- Every PASS-CHECK line must show its expected value in (); every ERROR is an expected rejection.
\set ON_ERROR_STOP 0
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@test'),('00000000-0000-0000-0000-00000000000b','b@test');
insert into exercise (id, user_id, name, primary_muscle) values ('10000000-0000-0000-0000-000000000000', null,'Squat','quads');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true) is null;
insert into bodyweight (date, kg) values ('2026-12-06', 80);
select 'PASS-CHECK A sees own bodyweight (1): ' || count(*) from bodyweight;
select 'PASS-CHECK A sees shared exercise (1): ' || count(*) from exercise where id = '10000000-0000-0000-0000-000000000000';
update exercise set name='x' where user_id is null;
select 'PASS-CHECK shared exercise unchanged (Squat): ' || name from exercise where id = '10000000-0000-0000-0000-000000000000';
savepoint s; insert into bodyweight (user_id, date, kg) values ('00000000-0000-0000-0000-00000000000b','2026-12-06',1); rollback to s;
savepoint s; delete from bodyweight; rollback to s;
savepoint s; insert into exercise (user_id, name, primary_muscle) values (null,'x','x'); rollback to s;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true) is null;
select 'PASS-CHECK B sees A bodyweight (0): ' || count(*) from bodyweight;
update bodyweight set kg = 1;
reset role;
select 'PASS-CHECK A weight after B update (80): ' || kg from bodyweight;
set local role anon;
savepoint s; select count(*) from bodyweight; rollback to s;
-- Catalog guard: fails the snapshot if any future table skips RLS or the grant rules (AGENTS.md §4).
reset role;
create temp view public_tables as
  select c.oid, c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p');
select 'PASS-CHECK public tables without RLS (none): ' || coalesce(string_agg(relname, ','), 'none')
  from public_tables where not relrowsecurity;
select 'PASS-CHECK public tables reachable by anon/PUBLIC (none): ' || coalesce(string_agg(relname, ','), 'none')
  from public_tables
  where has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or has_table_privilege('public', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER');
select 'PASS-CHECK public tables authenticated can hard-delete (none): ' || coalesce(string_agg(relname, ','), 'none')
  from public_tables where has_table_privilege('authenticated', oid, 'DELETE,TRUNCATE');
