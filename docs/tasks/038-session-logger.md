# 038 · Session logger
Owner: frontend   Branch: task/038-session-logger   Depends: 036, 037
Contract: `startSession`, `getSessionDetail`, `logSet`, `updateSet`, `deleteSet`, `previousPerformanceForExercise`, `sessionPrs`, `finishSession`, `discardSession` (036), plus `exerciseProgressHistory` and `workout_template_item.target_kg` (added here). The weight unit comes from `profile.unit_pref`; convert only for display and input with core `kgToLb` and `lbToKg`, and store kg. PR badges come only from `sessionPrs`, with no PR math in the UI. Week-to-week reps and the overload suggestion come only from core `weeklyRepChange` and `monthlyOverloadSuggestion`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- Templates take an optional starting weight per exercise (`target_kg`, 0–2000 kg, entered in the user's unit).
- `/workouts/session`: the active session, one block per exercise from `getSessionDetail`. Each block shows the previous performance inline ("Last: 100 kg × 5, 100 × 5"), the week-to-week rep change ("+2 reps vs last wk", plus the last four weeks' best-session reps) and the monthly overload suggestion ("Try 102.5 kg (+2.5) · hit target 2×" with a Use pill that fills the weight field, or "Stay at 100 kg · reason"). A new set prefills from the matching previous set, else the block's last set, else the template's `target_kg` and `target_reps`; every field stays editable. Each set has reps, weight, optional RPE and a warm-up toggle. Tap a set to edit or delete it.
- Add an exercise to the session from the 037 picker.
- When `sessionPrs` reports a set, it shows a PR badge (weight or e1RM) as soon as the set is logged.
- Finish takes optional notes and shows a summary with any PRs. Discard has a confirm step. Both return to `/workouts`.
- Start from a template or empty (037 buttons). Reopening the app shows Resume on Workouts for the active session.

Overload rule (core `monthlyOverloadSuggestion`, worked examples in `overload.test.ts`): over working sets in the last 30 days, the current weight is the latest session's top set; a session within 5% of it counts. Increase when 2+ such sessions, the last two average a logged RPE ≤ 8.5 (or log none), and either every set of the last two hit the target reps, or top-set reps rose 2+ over the month without dipping last time. Step: +2.5 kg / +5 lb (barbell, machine, smith, default) or +1.25 kg / +2.5 lb (dumbbell, cable, kettlebell); bodyweight at 0 kg gets +1 rep. Otherwise hold, with the reason.

Files to touch: `apps/app/src/app/workouts/session.tsx` (new), `apps/app/src/app/workouts/index.tsx` (start/resume wiring only), `apps/app/src/app/workouts/template.tsx` (start weight), `apps/app/src/components/**`, `apps/app/src/app/_layout.tsx` (only for the new route), `apps/app/src/data/training.ts` + test, `apps/app/src/db/schema.ts`, `apps/app/drizzle/**`, `packages/core/src/overload.ts` + test, `packages/core/src/index.ts`, `packages/core/src/schemas.ts` + test, `supabase/migrations/20261215000000_template_target_kg.sql`, `supabase/tests/bounds_test.*`, `docs/PDR.md` §3.3, `docs/decisions.md`, `AGENTS.md` §1
Acceptance:
- [x] Start from a template: its exercises show with targets and last time's sets; logging prefills from them
- [x] With unit `lb`, entering 225 stores 102.06 kg (`lbToKg`), and the field shows 225 again
- [x] A heavier set than any earlier session shows a PR badge; the first-ever session shows none
- [x] Finish saves notes, and the session shows under Recent; Discard removes it
- [x] A template exercise saves a starting weight in the user's unit (stored kg) and prefills the first set when there is no history
- [x] Each block shows the week-to-week rep change and the monthly overload suggestion; Use fills the weight, which stays editable
- [x] `target_kg` is bounded 0–2000 in Postgres (NaN and Infinity rejected) and zod; `supabase/tests/run.sh` green
- [x] Core `weeklyRepChange` and `monthlyOverloadSuggestion` tested first with worked examples; `@kiln/core` branch coverage 100%
- [ ] M3 exit run: log a 5-exercise session with the network off (the human records it)
- [x] Screenshots at 360px and 1280px (template editor with start weight, session with prefill, rep change, overload suggestion and a PR badge, finish summary); `pnpm check` green
