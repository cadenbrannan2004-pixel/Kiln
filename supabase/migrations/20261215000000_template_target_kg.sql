-- A starting weight per template exercise (docs/tasks/038-session-logger.md), in kg like workout_set.kg and
-- with the same bounds; the finite upper bound also rejects NaN and Infinity. Null = no starting weight.
alter table workout_template_item
  add column target_kg numeric constraint workout_template_item_target_kg_check check (target_kg between 0 and 2000);
