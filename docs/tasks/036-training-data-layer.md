# 036 · Exercise library seed and local training data layer
Owner: claude   Branch: task/036-training-data-layer   Depends: 008 (`detectPRs`, `e1rm`), 011 (Drizzle tables), 018 (`rows.ts`, `test-db.ts`)
Contract: same rules as 018/019: zod-parse every row with the core schemas before writing, `updated_at` on every write, soft delete only, `db` first argument, weights in kg. PRs come only from core `detectPRs` (decision 2026-12-07: no history = baseline, no PR); no e1RM or PR math in this layer. Seed exercises are shared rows (`user_id: null`, decision 2026-12-06) with fixed ids and a fixed `updated_at`, so every device and, later, the server hold the same rows. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), [§3.3](../PDR.md#33-data-model-v1).
- `apps/app/src/data/exerciseSeed.ts`: about 100 common lifts `{ id, name, primary_muscle, equipment }`. Muscles: chest, back, shoulders, quads, hamstrings, glutes, biceps, triceps, calves, core. Equipment: barbell, dumbbell, machine, cable, bodyweight, kettlebell, or null.
- `apps/app/src/data/training.ts`:
  - Exercises: `seedExercises(db)` (idempotent), `listExercises(db, { muscle?, query? })`, `createCustomExercise(db, userId, { name, primary_muscle, equipment })`, `deleteExercise(db, userId, id)` (own custom only; a seed row throws)
  - Templates: `listWorkoutTemplates(db)`, `getWorkoutTemplate(db, id)` → `{ template, items: { item, exercise }[] }` with items by `position`; `saveWorkoutTemplate(db, userId, { id?, name, items: { exercise_id, target_sets, target_reps }[] })` creates, or replaces name and items (reorder = save in the new order); `deleteWorkoutTemplate(db, userId, id)` soft-deletes it and its items
  - Sessions: `startSession(db, userId, templateId?)` (throws while another session is active), `getActiveSession(db)`, `getSessionDetail(db, id)` → the session, its template, and one block per exercise (template order first, then exercises logged outside it) with targets and sets; `listRecentSessions(db, limit = 20)` (finished, newest first, with set and exercise counts); `finishSession(db, userId, id, notes?)`, `discardSession(db, userId, id)` (soft-deletes it and its sets)
  - Sets: `logSet(db, userId, { session_id, exercise_id, reps, kg, rpe?, is_warmup? })` (appends at the next position), `updateSet(db, userId, id, patch)`, `deleteSet(db, userId, id)`
  - `previousPerformanceForExercise(db, exerciseId, excludeSessionId?)` → the sets of the most recent other finished session with that exercise, or null
  - `sessionPrs(db, sessionId)` → core `detectPRs(history, sessionSets)`, where history is the sets of earlier non-deleted sessions
- `apps/app/src/db/client.ts`: call `seedExercises` after `migrate`
Files to touch: `apps/app/src/data/exerciseSeed.ts`, `apps/app/src/data/training.ts`, `apps/app/src/data/training.test.ts` (all new), `apps/app/src/db/client.ts` (the seed call after `migrate`)
Do not touch: `packages/core/**`, `apps/app/src/db/schema.ts`, `apps/app/drizzle/**`, `apps/app/src/app/**`, `supabase/**`
Not in this card: a Supabase seed migration. Nothing syncs until M4, so the server doesn't need the seed rows yet. The sync card ships them as a migration built from `exerciseSeed.ts`, with the same ids, before the first set is pushed, because `workout_set.exercise_id` references `exercise`.
Acceptance:
- [x] The seed has 90–110 exercises with unique ids and names, every muscle group above at least 3 times, and every row parses with `exerciseSchema`; `seedExercises` twice leaves one copy
- [x] `listExercises` filters by muscle and by a case-insensitive name match, skips deleted rows, and orders by name; `deleteExercise` on a seed row throws
- [x] `saveWorkoutTemplate` with 3 items, then saved again with 2 in another order: `getWorkoutTemplate` returns the 2 in the new order and the old items are soft-deleted
- [x] `startSession` from a template, log sets on two exercises (one not in the template): `getSessionDetail` lists the template exercises first with their targets, then the extra one; a second `startSession` throws until the first is finished
- [x] `previousPerformanceForExercise` returns the last finished session's sets for that exercise, skips the current and discarded sessions, and returns null with no history
- [x] `sessionPrs`: the first session gives none (baseline), and a heavier set in the next gives a `weight` and an `e1rm` PR
- [x] `discardSession` soft-deletes the session and its sets; `finishSession` sets `ended_at` and notes
- [x] `pnpm check` green
