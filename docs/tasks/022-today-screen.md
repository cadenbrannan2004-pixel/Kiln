# 022 · Today screen (daily log)
Owner: antigravity   Branch: task/022-today-screen   Depends: 018, 019, 020
Contract: `loadDay(db, date)` (018) gives entries, totals, targets and remaining; `updateLog`/`deleteLog` (018) edit an entry; `templateFromSlot` (019) saves a slot as a meal template. `useUserId()` (020) for writes. No math in the screen: display rounds to whole kcal/grams only. Weights stay grams. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
Files to touch: `apps/app/src/app/index.tsx` (replace the spike), `apps/app/src/components/**` (new, shared UI pieces)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`, `apps/app/src/app/_layout.tsx`
Acceptance (shipped in #33, 2026-12-12; 030 replaced the slots with timed meals and 029 rebuilt the screen, so their cards hold the current behaviour):
- [x] Header: date with previous/next day and "today"; kcal and the three macros as eaten / target with remaining (negative shown as "over"); no targets → a prompt linking to `/targets`
- [x] Four slot sections (breakfast, lunch, dinner, snack), each with its subtotal, entries (name, grams, kcal) and an "add" button to `/search?slot=…&date=…`
- [x] Tap an entry to edit grams or slot, or delete it; the totals update right away
- [x] Slot menu: "save as meal" (name prompt → `templateFromSlot`)
- [x] Empty day shows empty slot sections, not a blank screen
- [x] Screenshots at 360px and 1280px: a day with entries in 3 slots and targets set, and an empty day; `pnpm check` green
