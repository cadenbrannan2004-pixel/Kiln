-- Run with supabase/tests/run.sh (local Supabase DB, rolled-back transaction, diffed against the .expected snapshot).
-- Every PASS-CHECK line must show its expected value in (); every ERROR is an expected rejection.
-- Card 044: shared seed rows exist for synced FKs, and the server stamps synced_at (the pull cursor).
\set ON_ERROR_STOP 0
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a','a@test');
select 'PASS-CHECK seeded shared exercises (102): ' || count(*) from exercise where user_id is null;
select 'PASS-CHECK seeded shared foods (117): ' || count(*) from food where user_id is null and source_id like 'seed:%';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true) is null;
-- A device pushes a session and a set on a seeded exercise (Deadlift), and a log of a seeded food (Banana): FKs hold.
insert into workout_session (id, started_at, updated_at) values ('a0000000-0000-0000-0000-0000000000a3', '2026-12-16T08:00:00Z', '2026-12-16T08:00:00Z');
insert into workout_set (session_id, exercise_id, position, reps, kg) values ('a0000000-0000-0000-0000-0000000000a3', '0844e902-484a-51aa-8e92-94a7d8b69daa', 0, 5, 100);
insert into meal (id, date, minute_of_day) values ('a0000000-0000-0000-0000-0000000000a4', '2026-12-16', 480);
insert into food_log (date, meal_id, food_id, grams)
  select '2026-12-16', 'a0000000-0000-0000-0000-0000000000a4', id, 120 from food where source_id = 'seed:banana';
select 'PASS-CHECK set on a seeded exercise (1): ' || count(*) from workout_set;
select 'PASS-CHECK log of a seeded food (1): ' || count(*) from food_log;
-- An offline edit pushed late: updated_at is old, synced_at is the server's clock, whatever the client sends.
insert into bodyweight (id, date, kg, updated_at, synced_at) values
  ('a0000000-0000-0000-0000-0000000000b1', '2026-01-01', 80, '2026-01-01T00:00:00Z', '2000-01-01T00:00:00Z');
select 'PASS-CHECK synced_at stamped by the server (t): ' || (synced_at > now() - interval '1 minute') from bodyweight;
select 'PASS-CHECK updated_at kept as sent (2026-01-01 00:00:00+00): ' || updated_at from bodyweight;
create temp table before_update as select synced_at from bodyweight;
update bodyweight set kg = 81, synced_at = '2000-01-01T00:00:00Z';
select 'PASS-CHECK update moves synced_at forward (t): ' || (b.synced_at > o.synced_at) from bodyweight b, before_update o;
-- The seed is idempotent: a second run inserts nothing.
reset role;
insert into exercise (id, user_id, updated_at, name, primary_muscle) values ('0844e902-484a-51aa-8e92-94a7d8b69daa', null, '2026-12-14T00:00:00Z', 'x', 'x') on conflict (id) do nothing;
select 'PASS-CHECK seed row unchanged on re-run (Deadlift): ' || name from exercise where id = '0844e902-484a-51aa-8e92-94a7d8b69daa';
-- Every synced table has synced_at and its trigger.
select 'PASS-CHECK public tables without synced_at trigger (none): ' || coalesce(string_agg(c.relname, ','), 'none')
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'stamp_synced_at');
