# 038 · Session logger
Owner: frontend   Branch: task/038-session-logger   Depends: 036, 037
Contract: `startSession`, `getSessionDetail`, `logSet`, `updateSet`, `deleteSet`, `previousPerformanceForExercise`, `sessionPrs`, `finishSession`, `discardSession` (036). The weight unit comes from `profile.unit_pref`; convert only for display and input with core `kgToLb` and `lbToKg`, and store kg. PR badges come only from `sessionPrs`, with no PR math in the UI. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `/workouts/session`: the active session, one block per exercise from `getSessionDetail`. Each block shows the previous performance inline ("Last: 100 kg × 5, 100 × 5") and prefills a new set's reps and weight from the matching previous set, or else from the block's last set. Each set has reps, weight, optional RPE and a warm-up toggle. Tap a set to edit or delete it.
- Add an exercise to the session from the 037 picker.
- When `sessionPrs` reports a set, it shows a PR badge (weight or e1RM) as soon as the set is logged.
- Finish takes optional notes and shows a summary with any PRs. Discard has a confirm step. Both return to `/workouts`.
- Start from a template or empty (037 buttons). Reopening the app resumes the active session.
Files to touch: `apps/app/src/app/workouts/session.tsx` (new), `apps/app/src/app/workouts/index.tsx` (start/resume wiring only), `apps/app/src/components/**`, `apps/app/src/app/_layout.tsx` (only for the new route)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] Start from a template: its exercises show with targets and last time's sets; logging prefills from them
- [ ] With unit `lb`, entering 225 stores 102.06 kg (`lbToKg`), and the field shows 225 again
- [ ] A heavier set than any earlier session shows a PR badge; the first-ever session shows none
- [ ] Finish saves notes, and the session shows under Recent; Discard removes it
- [ ] M3 exit run: log a 5-exercise session with the network off (the human records it)
- [ ] Screenshots at 360px and 1280px (session with prefill and a PR badge, finish summary); `pnpm check` green
