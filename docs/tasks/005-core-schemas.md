# 005 · Core zod schemas + coverage gate
Owner: claude   Branch: task/005-core-schemas   Depends: —
Contract: one zod object per table in `supabase/migrations/20261206000000_init.sql`, same snake_case column names (sync passes rows through untouched). Export the schema and its inferred type for each table (`Profile`/`profileSchema`, `Targets`, `Food`, `MealTemplate`, `MealTemplateItem`, `FoodLog`, `Bodyweight`, `Exercise`, `WorkoutTemplate`, `WorkoutTemplateItem`, `WorkoutSession`, `WorkoutSet`) plus enums `Slot`, `FoodSource`, `Sex`, `UnitPref`. Spec: [docs/PDR.md#33-data-model-v1](../PDR.md#33-data-model-v1).
Types: `uuid` → `z.uuid()`; `numeric`/`int` → `z.number()` (`.int()` for int); `date` → `z.iso.date()`; `timestamptz` → `z.iso.datetime({ offset: true })`; nullable columns → `.nullable()`. `user_id` is nullable only on `food` and `exercise` (shared seed rows).
Files to touch:
- `packages/core/package.json`, `pnpm-lock.yaml` (add devDep `@vitest/coverage-v8`; `test` → `vitest run --coverage`)
- `packages/core/vitest.config.ts` (new: v8 coverage over `src/**/*.ts`, tests excluded, threshold `branches: 95`)
- `packages/core/src/schemas.ts`, `packages/core/src/schemas.test.ts` (new)
- `packages/core/src/index.ts` (re-export `schemas` plus `targets`, `totals`, `lifts`, `trend`, `merge`)
- `packages/core/src/{targets,totals,lifts,trend,merge}.ts` (new, each just `export {};`, so cards 006–010 never touch `index.ts` and can run in parallel)
Do not touch: `apps/**`, `supabase/**`
Acceptance:
- [x] A valid row for every table parses (table-driven test)
- [x] Every single-column `check` in the migration has a rejecting test (e.g. bodyweight `kg: 0`, `rpe: 11`, `slot: 'brunch'`, `activity_factor: 3`). The cross-column `ended_at >= started_at` stays DB-only.
- [x] A Supabase-style timestamp `2026-12-07T10:00:00+00:00` and a `Z` timestamp both parse
- [x] `pnpm --filter @liftlog/core test` fails if branch coverage < 95% (try it once by deleting a test, then restore)
- [x] New dependency justified in the PR
- [x] `pnpm check` green
