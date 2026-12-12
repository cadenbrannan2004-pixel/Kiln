# 024 · Food search and add
Owner: antigravity   Branch: task/024-search-screen   Depends: 021, 022, 023 (shares `index.tsx` and `components/**`)
Contract: `recentFoods` (018) before typing; `searchFoods`, `pickRemote` (021); `logFood(db, userId, target, { food_id, grams })` (030). The route gives the target: `/search?meal=<id>` adds to that meal (`{ meal_id }`), `/search?date=YYYY-MM-DD&at=HH:MM` starts one (`{ date, minute_of_day: parseClock(at) }`, core); the meal row is written with the first food, so backing out leaves nothing. Search runs on submit (OFF allows 10 searches/min), not on every keystroke; local results may update as you type. Per-100 g values come from the food; the preview uses core `entryMacros`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
Files to touch: `apps/app/src/app/search.tsx` (new), `apps/app/src/app/index.tsx` only if the add buttons need a fix, `apps/app/src/components/**`, `apps/app/src/app/_layout.tsx` (only to add `search` as `<Stack.Screen>` inside `<Stack.Protected guard={!!session}>`: a route left out is reachable signed out, and its `useUserId()` throws)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] Opened from a meal's "add" or "Start meal": empty query shows recent foods; typing filters saved foods; submit adds remote results under "USDA" and "Open Food Facts" headings with brand and kcal/100 g
- [ ] Picking a food opens an amount step: grams (prefilled with `serving_g` or 100), the meal it goes into ("Meal n · HH:MM" or "New meal · HH:MM", from the route), live kcal/macros preview; "add" logs it and returns to Today
- [ ] Offline: a notice that only saved foods are shown; picking a saved food still logs
- [ ] Loading and "no results" states
- [ ] Links to "create custom food" (025) and "scan barcode" (026) are present (can be disabled until those land)
- [ ] Signed out, opening `/search` by URL lands on `/sign-in`
- [ ] Screenshots at 360px and 1280px: recents, results from both sources, amount step; `pnpm check` green
