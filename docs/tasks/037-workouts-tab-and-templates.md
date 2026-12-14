# 037 · Workouts tab, exercise picker and workout templates
Owner: frontend   Branch: task/037-workouts-tab   Depends: 036
Contract: `listExercises`, `createCustomExercise`, `deleteExercise`, `listWorkoutTemplates`, `getWorkoutTemplate`, `saveWorkoutTemplate`, `deleteWorkoutTemplate`, `getActiveSession`, `listRecentSessions` (036). Visual system per `DESIGN.md` and `components/theme.ts` / `ui.tsx`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `/workouts`: the Workouts tab in the floating tab bar, now enabled on Today and here. It shows a cream "Resume workout" card when `getActiveSession` has one, otherwise "Start empty workout". Below that are the templates (name, exercise count, each with a Start button) and recent sessions.
- `/workouts/template?id=` (or with no id, a new one): name, then an ordered list of exercises with target sets × reps. Add exercises from the picker, move them up or down, remove them, Save, and Delete (with a confirm step).
- Exercise picker (a sheet or a screen): search by name, filter chips by muscle, and "Create exercise" (name, muscle, equipment) when nothing matches. Your own custom exercises can be deleted.
Files to touch: `apps/app/src/app/workouts/**` (new), `apps/app/src/components/**`, `apps/app/src/app/index.tsx` (the Workouts tab's `onPress` only), `apps/app/src/app/_layout.tsx` (only to add the new routes inside the signed-in `Stack.Protected` group)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [x] The Workouts tab opens `/workouts` from Today, and Food goes back
- [x] Create a "Push" template with 3 exercises, reorder them, save it, reopen it, and it comes back in the new order; delete it, and it's gone
- [x] The picker filters by muscle and name; a custom exercise you create shows up in it at once
- [x] Signed out, `/workouts` by URL lands on `/sign-in`
- [x] Screenshots at 360px and 1280px (workouts home, template editor, picker); `pnpm check` green
