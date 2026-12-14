# 035 · Activity level tags and selected description (Style 1)
Owner: frontend   Branch: task/035-activity-descriptions   Depends: 033 (stacked on `task/033-targets-units-age`; merge #46 first)
Contract: activity factors stay `1.2`, `1.375`, `1.55`, `1.725` and `1.9` (Mifflin-St Jeor multipliers stored as `activity_factor`). Only the labels and copy change, so `@kiln/core` math and the DB values don't. Use `Choices` from `ui.tsx` and the tokens in `theme.ts` (`type.small`, `colors.inkMuted`).
Files to touch: `apps/app/src/app/targets.tsx`, `AGENTS.md`, `docs/tasks/035-activity-descriptions.md` (this card)
Do not touch: `packages/core/**`, `apps/app/src/data/**`, `apps/app/src/components/**`, `supabase/**`
Acceptance:
- [x] Chips read `Desk / No gym` (1.2), `1–2 days/wk` (1.375), `3–5 days/wk` (1.55), `6–7 days/wk` (1.725) and `2×/day or Athlete` (1.9)
- [x] Under the chips, a `type.small` / `inkMuted` line shows the selected level's description, announced politely (`accessibilityLiveRegion` on Android, `aria-live` on web). With nothing picked it shows "Pick the level closest to your typical week."
- [x] Multipliers unchanged: a saved profile reselects its chip and shows its description
- [x] `pnpm check` green
- [ ] (UI) screenshots at 360px and 1280px: the chips wrap cleanly. The reviewer captures them in a signed-in browser
