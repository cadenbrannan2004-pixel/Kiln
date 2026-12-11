# 027 · Meal templates screen
Owner: antigravity   Branch: task/027-meal-templates   Depends: 019, 026 (shares `search.tsx` and `index.tsx`)
Contract: `listMealTemplates`, `saveMealTemplate`, `renameMealTemplate`, `deleteMealTemplate`, `logMealTemplate` (019). Saving from a day's slot is already on Today (022). Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
Files to touch: `apps/app/src/app/meals.tsx` (new), `apps/app/src/app/search.tsx` ("meals" tab or section that logs a template into the route's slot), `apps/app/src/app/index.tsx` (one link), `apps/app/src/components/**`
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] List of templates with item count and total kcal/macros; rename and delete
- [ ] From search (opened for a slot), picking a template logs all its items into that slot and returns to Today with the totals updated
- [ ] Screenshots at 360px and 1280px (list, search with meals); `pnpm check` green
