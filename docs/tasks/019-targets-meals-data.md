# 019 · Local data layer: profile, targets and meal templates
Owner: claude   Branch: task/019-targets-meals-data   Depends: 018 (`rows.ts`, `test-db.ts`, `logFood`)
Contract: same rules as 018 (zod-parse every row, `updated_at` on every write, soft delete, db first argument). Suggested targets use core `bmr`, `ageFromBirthYear`, `tdee`, `macroSplit` (decision 2026-12-07 for the split). Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `apps/app/src/data/targets.ts`:
  - `loadProfile(db)` → `Profile | undefined`; `saveProfile(db, userId, fields)` upserts the one profile row
  - `logBodyweight(db, userId, date, kg)`; `latestBodyweight(db)` → `Bodyweight | undefined`
  - `suggestTargets(profile, kg, today)` → `{ kcal, protein_g, carbs_g, fat_g } | undefined` (`undefined` if sex, birth year, height or activity factor is missing); kcal rounded to a whole number
  - `loadTargets(db, date)` → `Targets | undefined`: core `targetsForDate` over the saved rows
  - `setTargets(db, userId, { effective_from, kcal, protein_g, carbs_g, fat_g })` inserts a new row (history kept; `targetsForDate` picks the one in effect)
- `apps/app/src/data/meals.ts`:
  - `saveMealTemplate(db, userId, name, items: { food_id, grams }[])` → template id; `renameMealTemplate`; `deleteMealTemplate` (soft-deletes items too)
  - `listMealTemplates(db)` → `{ template, items: { item, food }[], macros }[]`, `macros` summed with core `entryMacros`
  - `logMealTemplate(db, userId, templateId, date, slot)` → one `food_log` row per item, all in one transaction
  - `templateFromSlot(db, userId, name, date, slot)`: saves that slot's current entries as a template ("my usual breakfast")
Files to touch: `apps/app/src/data/targets.ts`, `apps/app/src/data/meals.ts`, `apps/app/src/data/targets.test.ts`, `apps/app/src/data/meals.test.ts` (all new)
Do not touch: `packages/core/**`, `apps/app/src/db/**`, other `apps/app/src/data/*.ts` except importing from them, `apps/app/src/app/**`, `supabase/**`
Acceptance:
- [ ] `suggestTargets` for a male, born 1996, 180 cm, factor 1.55, 80 kg on 2026-12-11 → kcal round(1780 × 1.55) = 2759, protein 160, fat 77, carbs 357; missing height → `undefined`
- [ ] `saveProfile` twice keeps one row; `setTargets` twice on different dates keeps both and `loadTargets`/`loadDay` (018) use the one in effect
- [ ] `logMealTemplate` with 2 items writes 2 logs with the template's grams; a deleted item is skipped; a failing item rolls back the whole template
- [ ] `templateFromSlot` from a breakfast with 3 entries makes a template with 3 items; an empty slot throws
- [ ] `listMealTemplates` excludes deleted templates and sums macros
- [ ] `pnpm check` green
