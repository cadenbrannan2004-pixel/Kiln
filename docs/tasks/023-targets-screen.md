# 023 · Targets screen
Owner: antigravity   Branch: task/023-targets-screen   Depends: 019, 022
Contract: `loadProfile`/`saveProfile`, `latestBodyweight`/`logBodyweight`, `suggestTargets`, `loadTargets`, `setTargets` (019). Activity factors: 1.2 sedentary, 1.375 light, 1.55 moderate, 1.725 very active, 1.9 extra. Height in cm, weight in kg (the lb toggle is v1.1). Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
Files to touch: `apps/app/src/app/targets.tsx` (new), `apps/app/src/app/index.tsx` (one link to `/targets`), `apps/app/src/components/**`, `apps/app/src/app/_layout.tsx` (only to add `targets` as `<Stack.Screen>` inside `<Stack.Protected guard={!!session}>`: a route left out is reachable signed out, and its `useUserId()` throws)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] Profile form (sex, birth year, height, activity, current weight); saving it fills a "suggested" row from `suggestTargets`
- [ ] Four target fields (kcal, protein, carbs, fat), prefilled from `loadTargets(db, today)` or the suggestion; "use suggestion" copies it in; save calls `setTargets` with today as `effective_from`
- [ ] Out-of-range input (e.g. 30000 kcal) shows the field's error instead of throwing
- [ ] Back on Today, the header shows the new targets
- [ ] Signed out, opening `/targets` by URL lands on `/sign-in`
- [ ] Screenshots at 360px and 1280px (empty profile, filled with suggestion); `pnpm check` green
