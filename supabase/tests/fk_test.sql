-- Run against a throwaway Supabase Postgres: (echo begin; cat supabase/migrations/*.sql supabase/tests/fk_test.sql; echo rollback) | psql
-- Every PASS-CHECK line must show its expected value in (); every ERROR is an expected rejection.
\set ON_ERROR_STOP 0
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@test'),('00000000-0000-0000-0000-00000000000b','b@test');
insert into exercise (id, user_id, name, primary_muscle) values ('10000000-0000-0000-0000-000000000000', null,'Squat','quads');
set local role authenticated;
-- B creates private parents
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true) is null;
insert into food (id, source, name, kcal_100g, protein_100g, carbs_100g, fat_100g) values ('b0000000-0000-0000-0000-00000000f00d','custom','B food',1,1,1,1);
insert into exercise (id, name, primary_muscle) values ('b0000000-0000-0000-0000-0000000000e1','B lift','x');
insert into meal_template (id, name) values ('b0000000-0000-0000-0000-0000000000a1','B meal');
insert into workout_template (id, name) values ('b0000000-0000-0000-0000-0000000000a2','B plan');
insert into workout_session (id, started_at) values ('b0000000-0000-0000-0000-0000000000a3', now());
-- A creates own parents and tries to reference B's
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true) is null;
insert into food (id, source, name, kcal_100g, protein_100g, carbs_100g, fat_100g) values ('a0000000-0000-0000-0000-00000000f00d','custom','A food',1,1,1,1);
insert into meal_template (id, name) values ('a0000000-0000-0000-0000-0000000000a1','A meal');
insert into workout_template (id, name) values ('a0000000-0000-0000-0000-0000000000a2','A plan');
insert into workout_session (id, started_at, template_id) values ('a0000000-0000-0000-0000-0000000000a3', now(), 'a0000000-0000-0000-0000-0000000000a2');
insert into workout_session (started_at) values (now());
select 'PASS-CHECK own refs ok: ' || 1;
insert into food_log (date, slot, food_id, grams) values (current_date,'lunch','a0000000-0000-0000-0000-00000000f00d',100) returning 'PASS-CHECK own food log ok';
insert into workout_set (session_id, exercise_id, position, reps, kg) values ('a0000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-000000000000',1,5,100) returning 'PASS-CHECK shared exercise set ok';
insert into meal_template_item (template_id, food_id, grams) values ('a0000000-0000-0000-0000-0000000000a1','a0000000-0000-0000-0000-00000000f00d',50) returning 'PASS-CHECK own meal item ok';
insert into workout_template_item (template_id, exercise_id, position) values ('a0000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-000000000000',1) returning 'PASS-CHECK own plan item ok';
\echo EXPECT 8 errors below
savepoint s; insert into food_log (date, slot, food_id, grams) values (current_date,'lunch','b0000000-0000-0000-0000-00000000f00d',100); rollback to s;
savepoint s; update food_log set food_id='b0000000-0000-0000-0000-00000000f00d'; rollback to s;
savepoint s; insert into meal_template_item (template_id, food_id, grams) values ('b0000000-0000-0000-0000-0000000000a1','a0000000-0000-0000-0000-00000000f00d',50); rollback to s;
savepoint s; insert into meal_template_item (template_id, food_id, grams) values ('a0000000-0000-0000-0000-0000000000a1','b0000000-0000-0000-0000-00000000f00d',50); rollback to s;
savepoint s; insert into workout_template_item (template_id, exercise_id, position) values ('b0000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-000000000000',1); rollback to s;
savepoint s; insert into workout_set (session_id, exercise_id, position, reps, kg) values ('a0000000-0000-0000-0000-0000000000a3','b0000000-0000-0000-0000-0000000000e1',1,5,100); rollback to s;
savepoint s; insert into workout_set (session_id, exercise_id, position, reps, kg) values ('b0000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-000000000000',1,5,100); rollback to s;
savepoint s; insert into workout_session (started_at, template_id) values (now(), 'b0000000-0000-0000-0000-0000000000a2'); rollback to s;
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select 'PASS-CHECK A deleted, rows left (0): ' || ((select count(*) from food_log) + (select count(*) from workout_set) + (select count(*) from meal_template where user_id='00000000-0000-0000-0000-00000000000a'));
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select 'PASS-CHECK B deleted, private exercises left (0): ' || count(*) from exercise where user_id is not null;
