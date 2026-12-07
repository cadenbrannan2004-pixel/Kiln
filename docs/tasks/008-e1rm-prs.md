# 008 · e1RM + PR detection
Owner: claude   Branch: task/008-e1rm-prs   Depends: 005
Contract: pure functions in `packages/core/src/lifts.ts`, type `WorkoutSet` from `./schemas`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `e1rm(kg, reps)`: Epley `kg × (1 + reps/30)`; `reps === 1` returns `kg`; `reps === 0` returns `0`
- `detectPRs(history: WorkoutSet[], sessionSets: WorkoutSet[])` → `{ set_id, exercise_id, kind: 'weight' | 'e1rm', value, previous }[]`. Warm-up, soft-deleted and `reps === 0` (failed) sets never count, on either side. Must strictly beat the best in `history` for that exercise (a tie is not a PR). No history for an exercise means no PR (the first session sets the baseline). At most one PR per exercise per kind: the session's best set.
- `bestE1rmByExercise(sets)` → `Map<exercise_id, number>` (for the e1RM chart), skipping the same sets `detectPRs` skips
Files to touch: `packages/core/src/lifts.ts`, `packages/core/src/lifts.test.ts` (new)
Do not touch: `packages/core/src/index.ts`, any other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [ ] `e1rm(100, 5)` ≈ 116.67; `e1rm(100, 1)` = 100; `e1rm(100, 0)` = 0
- [ ] History best 100×5. A session with 105×3 gives a `weight` PR and no `e1rm` PR (115.5 < 116.67); 100×6 gives an `e1rm` PR only
- [ ] A tie, a warm-up set, a soft-deleted set, a `105×0` set, and an exercise with no history each give no PR
- [ ] `bestE1rmByExercise` returns the max e1RM per exercise and ignores warm-up, soft-deleted and 0-rep sets (an exercise with only those is absent from the map)
- [ ] Two beating sets for one exercise give one PR per kind, from the best set
- [ ] Branch coverage ≥ 95%; `pnpm check` green
