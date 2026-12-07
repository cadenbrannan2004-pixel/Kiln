# 006 · Targets: BMR, TDEE, macro split
Owner: claude   Branch: task/006-targets   Depends: 005
Contract: pure functions in `packages/core/src/targets.ts`, types from `./schemas`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `bmr({ sex, kg, heightCm, age })`: Mifflin-St Jeor: `10·kg + 6.25·cm − 5·age + 5` (male), `− 161` (female)
- `ageFromBirthYear(birthYear, today: 'YYYY-MM-DD')`: year difference (`ponytail:` only birth year is stored, so it can be off by one)
- `tdee(bmr, activityFactor)`: `bmr × factor`
- `macroSplit(kcal, kg)`: protein 2.0 g/kg, fat 25% of kcal (9 kcal/g), carbs the rest (4 kcal/g, floored at 0); each rounded to whole grams
- `targetsForDate(rows: Targets[], date)`: the non-deleted row with the latest `effective_from ≤ date` (equal `effective_from`: the later `updated_at` wins), else `undefined`
Files to touch: `packages/core/src/targets.ts`, `packages/core/src/targets.test.ts` (new)
Do not touch: `packages/core/src/index.ts`, any other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [ ] `bmr` male 80 kg, 180 cm, 30 y = 1780; female 60 kg, 165 cm, 25 y = 1345.25
- [ ] `ageFromBirthYear(1996, '2026-12-07')` = 30
- [ ] `tdee(1780, 1.55)` = 2759
- [ ] `macroSplit(2759, 80)` = `{ protein_g: 160, fat_g: 77, carbs_g: 357 }`; a tiny kcal gives `carbs_g: 0`, never negative
- [ ] `targetsForDate`: picks the newest effective row, ignores future rows and soft-deleted rows, returns `undefined` before the first row; two rows with the same `effective_from` return the one with the later `updated_at`
- [ ] Branch coverage ≥ 95% (gate from 005); `pnpm check` green
