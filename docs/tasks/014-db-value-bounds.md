# 014 · DB value bounds
Owner: claude   Branch: task/014-db-value-bounds   Depends: 005, 013
Contract: every numeric column rejects NaN, ±Infinity and implausible values; every free-text column has a length cap. The DB checks and the zod schemas in `@kiln/core` enforce the same limits, so the app rejects a bad row before sync does. Hosted check (2026-12-09): `'NaN'::numeric > 0` and `'Infinity'::numeric >= 0` are both true on PG 17, so today's `> 0` / `>= 0` checks let them through; 0 rows live.
Files to touch: `supabase/migrations/20261209000000_value_bounds.sql` (new), `supabase/tests/bounds_test.sql` (new), `supabase/tests/bounds_test.expected` (new), `packages/core/src/schemas.ts`, `packages/core/src/schemas.test.ts`, `docs/decisions.md`, `docs/tasks/011-drizzle-schema.md` (verdict addendum), `AGENTS.md`
Do not touch: `supabase/migrations/20261206000000_init.sql` (applied), `apps/app/**` (SQLite keeps no checks; zod is the app-side gate)
Limits (inclusive upper bound; a finite upper bound also rejects NaN, which Postgres sorts above every number, and ±Infinity):
| Column | Range |
|---|---|
| profile.height_cm | (0, 300] |
| targets.kcal | [0, 20000] |
| targets.protein_g / carbs_g / fat_g | [0, 2000] |
| food.serving_g | (0, 5000] |
| food.kcal_100g | [0, 1000] (pure fat is 900) |
| food.protein_100g / carbs_100g / fat_100g | [0, 100] |
| meal_template_item.grams, food_log.grams | (0, 10000] |
| bodyweight.kg | (0, 700] |
| workout_template_item.target_sets | (0, 100] |
| workout_template_item.target_reps | (0, 1000] |
| workout_set.kg | [0, 2000] |
| workout_set.reps | [0, 1000] |
| name (food, meal_template, exercise, workout_template), food.brand | ≤ 200 chars |
| food.source_id | ≤ 100 chars |
| exercise.primary_muscle / equipment | ≤ 50 chars |
| workout_session.notes | ≤ 5000 chars |
Acceptance:
- [x] Migration replaces each lower-bound-only check with a bounded one (same constraint name) and adds the text caps
- [x] `bounds_test.sql`: NaN, Infinity and over-limit values rejected per bounded column; too-long text rejected per capped column; every limit value itself accepted; `supabase/tests/run.sh` green
- [x] zod mirrors every limit; int columns use `z.int32()`; `workoutSessionSchema` rejects `ended_at < started_at`; tests cover each new rule
- [x] Core branch coverage stays ≥ 95%
- [ ] After merge: `list_migrations` on the hosted project shows `20261209000000`
- [x] `pnpm check` green
