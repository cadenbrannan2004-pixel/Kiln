-- Value bounds (docs/tasks/014-db-value-bounds.md).
-- Postgres numeric accepts 'NaN' and 'Infinity', and NaN sorts above every number, so a lower-bound-only
-- check (x > 0, x >= 0) lets both through. A finite upper bound rejects NaN and ±Infinity too.
-- Each check keeps its original name; text columns get a char_length cap.

alter table profile
  drop constraint profile_height_cm_check,
  add constraint profile_height_cm_check check (height_cm > 0 and height_cm <= 300);

alter table targets
  drop constraint targets_kcal_check,
  add constraint targets_kcal_check check (kcal between 0 and 20000),
  drop constraint targets_protein_g_check,
  add constraint targets_protein_g_check check (protein_g between 0 and 2000),
  drop constraint targets_carbs_g_check,
  add constraint targets_carbs_g_check check (carbs_g between 0 and 2000),
  drop constraint targets_fat_g_check,
  add constraint targets_fat_g_check check (fat_g between 0 and 2000);

alter table food
  drop constraint food_serving_g_check,
  add constraint food_serving_g_check check (serving_g > 0 and serving_g <= 5000),
  drop constraint food_kcal_100g_check,
  add constraint food_kcal_100g_check check (kcal_100g between 0 and 1000),
  drop constraint food_protein_100g_check,
  add constraint food_protein_100g_check check (protein_100g between 0 and 100),
  drop constraint food_carbs_100g_check,
  add constraint food_carbs_100g_check check (carbs_100g between 0 and 100),
  drop constraint food_fat_100g_check,
  add constraint food_fat_100g_check check (fat_100g between 0 and 100),
  add constraint food_name_check check (char_length(name) <= 200),
  add constraint food_brand_check check (char_length(brand) <= 200),
  add constraint food_source_id_check check (char_length(source_id) <= 100);

alter table meal_template
  add constraint meal_template_name_check check (char_length(name) <= 200);

alter table meal_template_item
  drop constraint meal_template_item_grams_check,
  add constraint meal_template_item_grams_check check (grams > 0 and grams <= 10000);

alter table food_log
  drop constraint food_log_grams_check,
  add constraint food_log_grams_check check (grams > 0 and grams <= 10000);

alter table bodyweight
  drop constraint bodyweight_kg_check,
  add constraint bodyweight_kg_check check (kg > 0 and kg <= 700);

alter table exercise
  add constraint exercise_name_check check (char_length(name) <= 200),
  add constraint exercise_primary_muscle_check check (char_length(primary_muscle) <= 50),
  add constraint exercise_equipment_check check (char_length(equipment) <= 50);

alter table workout_template
  add constraint workout_template_name_check check (char_length(name) <= 200);

alter table workout_template_item
  drop constraint workout_template_item_target_sets_check,
  add constraint workout_template_item_target_sets_check check (target_sets between 1 and 100),
  drop constraint workout_template_item_target_reps_check,
  add constraint workout_template_item_target_reps_check check (target_reps between 1 and 1000);

alter table workout_session
  add constraint workout_session_notes_check check (char_length(notes) <= 5000);

alter table workout_set
  drop constraint workout_set_kg_check,
  add constraint workout_set_kg_check check (kg between 0 and 2000),
  drop constraint workout_set_reps_check,
  add constraint workout_set_reps_check check (reps between 0 and 1000);
