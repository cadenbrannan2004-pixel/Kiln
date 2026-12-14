# 033 · Targets: metric/imperial units and age input
Owner: claude   Branch: task/033-targets-units-age   Depends: 019, 023
Contract: new pure helpers in `@kiln/core`: `kgToLb`, `lbToKg` (exact pound, 0.45359237 kg), `cmToFtIn` (whole feet + nearest whole inch, 12 carries), `ftInToCm`, and `birthYearFromAge(age, today)` beside `ageFromBirthYear`. The Units choice is `profile.unit_pref` (`'kg'` = metric kg/cm, `'lb'` = imperial lb/ft-in), saved with the profile; storage stays kg and cm (`saveProfile`, `logBodyweight`), and age is stored as `profile.birth_year`. No migration.
Files to touch: `packages/core/src/units.ts` (new), `packages/core/src/units.test.ts` (new), `packages/core/src/targets.ts`, `packages/core/src/targets.test.ts`, `packages/core/src/index.ts`, `apps/app/src/app/targets.tsx`, `AGENTS.md`, `docs/tasks/033-targets-units-age.md` (this card)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `supabase/**`
Acceptance:
- [x] Core: the five helpers are exported from `@kiln/core` with unit tests (exact pound, 180 cm → 5 ft 11 in, 182.8 cm → 6 ft 0 in carry, 5 ft 11 in → 180.34 cm, age ↔ birth year round trip); core branch coverage stays ≥ 95%
- [x] Targets → About you has a Units choice (Metric · kg, cm / Imperial · lb, ft/in), loaded from `profile.unit_pref` and saved with the profile
- [x] Switching units converts the entered height and weight in place (180 cm, 80 kg ↔ 5 ft 11 in, 176.4 lb) and clears a blank or invalid one; labels and errors name the active unit (lb up to 1,543; ft/in up to 9 ft 10 in)
- [x] Saving converts back to kg and cm via `@kiln/core`; a field left as loaded or converted saves its exact stored value, not its rounding (80 kg shown as 176.4 lb saves 80, and logs no new bodyweight)
- [x] Birth year is replaced by Age (years): shown as `ageFromBirthYear(birth_year, today)`, saved as `birthYearFromAge(age, today)`; ages outside 13–110 show "Enter an age from 13 to 110."
- [x] Screenshots at 360px and 1280px; `pnpm check` green
