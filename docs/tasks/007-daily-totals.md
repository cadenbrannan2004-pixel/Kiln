# 007 · Daily macro totals
Owner: claude   Branch: task/007-daily-totals   Depends: 005
Contract: pure functions in `packages/core/src/totals.ts`, types `Food`, `FoodLog`, `Targets`, `Slot` from `./schemas`. Export `type Macros = { kcal, protein_g, carbs_g, fat_g }`. No rounding in core; the UI rounds for display. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `entryMacros(food, grams)`: per-100 g values × grams / 100
- `dailyTotals(logs, foodsById: Map<string, Food>, date)` → `{ total: Macros, bySlot: Record<Slot, Macros> }`. Counts only that date's non-deleted logs. A soft-deleted *food* still counts (history stays correct). A log whose food is missing throws an `Error` naming the food id: it means a sync bug, so don't hide it.
- `remaining(total, target)`: target − total per macro; negative means over
Files to touch: `packages/core/src/totals.ts`, `packages/core/src/totals.test.ts` (new)
Do not touch: `packages/core/src/index.ts`, any other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [ ] 150 g of a food at 200 kcal / 10 p / 20 c / 5 f per 100 g gives 300 / 15 / 30 / 7.5
- [ ] `bySlot` has all four slots (zeros when empty); `total` equals their sum
- [ ] Other dates and soft-deleted logs are excluded; a soft-deleted food is still counted
- [ ] A missing food id throws with the id in the message
- [ ] `remaining` goes negative when over target
- [ ] Branch coverage ≥ 95%; `pnpm check` green
