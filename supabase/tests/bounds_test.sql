-- Run with supabase/tests/run.sh (local Supabase DB, rolled-back transaction, diffed against the .expected snapshot).
-- Card 014: one row per table sits exactly at every limit (PASS-CHECK), then each case sets one column on that
-- row and reports whether a check constraint rejected it. Any error other than a check violation aborts the file.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a','a@test');
\set u '''00000000-0000-0000-0000-00000000000a'''
insert into profile (user_id, height_cm, goal, goal_rate_pct) values (:u, 300, 'cut', 1.5);
insert into targets (user_id, effective_from, kcal, protein_g, carbs_g, fat_g) values (:u, current_date, 20000, 2000, 2000, 2000);
insert into food (id, user_id, source, source_id, name, brand, serving_g, kcal_100g, protein_100g, carbs_100g, fat_100g)
  values ('a0000000-0000-0000-0000-00000000f00d', :u, 'custom', repeat('x',100), repeat('x',200), repeat('x',200), 5000, 1000, 100, 100, 100);
insert into meal_template (id, user_id, name) values ('a0000000-0000-0000-0000-0000000000a1', :u, repeat('x',200));
insert into meal_template_item (user_id, template_id, food_id, grams) values (:u, 'a0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000f00d', 10000);
insert into meal (id, user_id, date, minute_of_day) values ('a0000000-0000-0000-0000-0000000000a4', :u, current_date, 1439);
insert into food_log (user_id, date, meal_id, food_id, grams) values (:u, current_date, 'a0000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-00000000f00d', 10000);
insert into bodyweight (user_id, date, kg) values (:u, current_date, 700);
insert into exercise (id, user_id, name, primary_muscle, equipment) values ('a0000000-0000-0000-0000-0000000000e1', :u, repeat('x',200), repeat('x',50), repeat('x',50));
insert into workout_template (id, user_id, name) values ('a0000000-0000-0000-0000-0000000000a2', :u, repeat('x',200));
insert into workout_template_item (user_id, template_id, exercise_id, position, target_sets, target_reps, target_kg) values (:u, 'a0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-0000000000e1', 0, 100, 1000, 2000);
insert into workout_session (id, user_id, started_at, notes) values ('a0000000-0000-0000-0000-0000000000a3', :u, now(), repeat('x',5000));
insert into workout_set (user_id, session_id, exercise_id, position, reps, kg) values (:u, 'a0000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-0000000000e1', 0, 1000, 2000);
select 'PASS-CHECK every limit value accepted: ' || 1;

create function pg_temp.try(tbl text, col text, val text) returns text language plpgsql as $$
begin
  execute format('update %I set %I = %L', tbl, col, val);
  return 'ACCEPTED';
exception when check_violation then return 'rejected';
end $$;

select tbl || '.' || col || ' = ' || left(val, 12) || ': ' || pg_temp.try(tbl, col, val) from (values
  ('profile','height_cm','NaN'), ('profile','height_cm','Infinity'), ('profile','height_cm','300.01'),
  ('profile','goal','recomp'), ('profile','goal','maintain'),
  ('profile','goal_rate_pct','0'), ('profile','goal_rate_pct','NaN'), ('profile','goal_rate_pct','Infinity'), ('profile','goal_rate_pct','1.51'),
  ('targets','kcal','NaN'), ('targets','kcal','Infinity'), ('targets','kcal','20000.01'), ('targets','kcal','-Infinity'),
  ('targets','protein_g','NaN'), ('targets','protein_g','Infinity'), ('targets','protein_g','2000.01'),
  ('targets','carbs_g','NaN'), ('targets','carbs_g','Infinity'), ('targets','carbs_g','2000.01'),
  ('targets','fat_g','NaN'), ('targets','fat_g','Infinity'), ('targets','fat_g','2000.01'),
  ('food','serving_g','NaN'), ('food','serving_g','Infinity'), ('food','serving_g','5000.01'),
  ('food','kcal_100g','NaN'), ('food','kcal_100g','Infinity'), ('food','kcal_100g','1000.01'),
  ('food','protein_100g','NaN'), ('food','protein_100g','Infinity'), ('food','protein_100g','100.01'),
  ('food','carbs_100g','NaN'), ('food','carbs_100g','Infinity'), ('food','carbs_100g','100.01'),
  ('food','fat_100g','NaN'), ('food','fat_100g','Infinity'), ('food','fat_100g','100.01'),
  ('food','name',repeat('x',201)), ('food','brand',repeat('x',201)), ('food','source_id',repeat('x',101)),
  ('meal_template','name',repeat('x',201)),
  ('meal_template_item','grams','NaN'), ('meal_template_item','grams','Infinity'), ('meal_template_item','grams','10000.01'),
  ('meal','minute_of_day','-1'), ('meal','minute_of_day','1440'),
  ('food_log','grams','NaN'), ('food_log','grams','Infinity'), ('food_log','grams','10000.01'),
  ('bodyweight','kg','NaN'), ('bodyweight','kg','Infinity'), ('bodyweight','kg','700.01'),
  ('exercise','name',repeat('x',201)), ('exercise','primary_muscle',repeat('x',51)), ('exercise','equipment',repeat('x',51)),
  ('workout_template','name',repeat('x',201)),
  ('workout_template_item','target_sets','101'), ('workout_template_item','target_reps','1001'),
  ('workout_template_item','target_kg','NaN'), ('workout_template_item','target_kg','Infinity'), ('workout_template_item','target_kg','2000.01'), ('workout_template_item','target_kg','-0.01'),
  ('workout_session','notes',repeat('x',5001)),
  ('workout_set','kg','NaN'), ('workout_set','kg','Infinity'), ('workout_set','kg','2000.01'),
  ('workout_set','reps','1001')
) as c(tbl, col, val);
