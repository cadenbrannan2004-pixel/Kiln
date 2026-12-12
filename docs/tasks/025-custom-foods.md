# 025 · Custom foods (create and edit)
Owner: antigravity   Branch: task/025-custom-foods   Depends: 018, 024
Contract: `saveFood` with `source: 'custom'`, `source_id: null`, `getFood` (loads `/food/[id]`), `updateFood`, `deleteFood` (018). Values are per 100 g; the form may take them per serving and convert with the serving size (the conversion is the only math, `value × 100 / serving_g`; keep it in one helper next to the form and test it). Bounds are the `foodSchema` ones. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), risk row "Food database gaps" in [§7](../PDR.md#7-risks).
Files to touch: `apps/app/src/app/food/new.tsx`, `apps/app/src/app/food/[id].tsx` (new), `apps/app/src/components/**`, `apps/app/src/app/search.tsx` (enable the link; edit action on a saved food), `apps/app/src/app/_layout.tsx` (only to add `food/new`, `food/[id]` as `<Stack.Screen>` inside `<Stack.Protected guard={!!session}>`: a route left out is reachable signed out, and its `useUserId()` throws)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`
Acceptance:
- [ ] Create: name, brand (optional), serving size (optional), kcal/protein/carbs/fat with a "per 100 g / per serving" switch; saved food shows up in search right away
- [ ] Edit any saved food (custom, OFF or USDA); delete hides it from search but past log entries still show
- [ ] Per-serving entry: 30 g serving with 120 kcal saves 400 kcal/100 g (helper test)
- [ ] Invalid values show field errors (missing name, 120 g protein per 100 g)
- [ ] Signed out, opening `/food/new` or `/food/<id>` by URL lands on `/sign-in`
- [ ] Screenshots at 360px and 1280px of create and edit; `pnpm check` green
