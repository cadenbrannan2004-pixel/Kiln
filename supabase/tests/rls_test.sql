-- Run against a throwaway Supabase Postgres: (echo begin; cat supabase/migrations/*.sql supabase/tests/rls_test.sql; echo rollback) | psql
-- Every PASS-CHECK line must show its expected value in (); every ERROR is an expected rejection.
\set ON_ERROR_STOP 0
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@test'),('00000000-0000-0000-0000-00000000000b','b@test');
insert into exercise (user_id, name, primary_muscle) values (null,'Squat','quads');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true) is null;
insert into bodyweight (date, kg) values ('2026-12-06', 80);
select 'PASS-CHECK A sees own bodyweight (1): ' || count(*) from bodyweight;
select 'PASS-CHECK A sees shared exercise (1): ' || count(*) from exercise;
update exercise set name='x' where user_id is null;
select 'PASS-CHECK shared exercise unchanged (Squat): ' || name from exercise;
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
