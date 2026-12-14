# 039 · Rest timer
Owner: frontend   Branch: task/039-rest-timer   Depends: 038
Contract: logging a set (038) starts the timer. Time comes from a stored end instant (`Date.now()` + duration), not a counting interval, so it stays right after the app is backgrounded or the screen re-renders. Native uses `expo-notifications` for a local notification at the end instant (new dependency, justify it in the PR); the web shows an in-app alert and vibrates where `navigator.vibrate` exists. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- A floating timer bar on `/workouts/session`: remaining mm:ss and a progress ring (`Ring` from `ui.tsx`), with −15 s, +15 s and Skip. The default rest is 90 s, with presets of 60, 90, 120 and 180 s; the last one picked is remembered for the session.
- Logging another set restarts it. Finishing or discarding the session cancels it and its scheduled notification.
Files to touch: `apps/app/src/components/RestTimer.tsx` (new), `apps/app/src/app/workouts/session.tsx`, `apps/app/package.json` + `pnpm-lock.yaml` (`expo-notifications`), `apps/app/app.json` (only if the plugin needs it)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] Logging a set starts a 90 s countdown; ±15 s and Skip work; it never goes below 0
- [ ] Backgrounded on a phone, a notification fires at the end; on the web, an in-app alert shows at the end
- [ ] Logging the next set restarts the timer; finishing the session cancels it, and no notification fires afterwards
- [ ] Screenshots at 360px and 1280px (timer running); `pnpm check` green
