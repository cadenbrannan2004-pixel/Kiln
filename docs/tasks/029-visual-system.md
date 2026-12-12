# 029 · Visual system and Today redesign
Owner: frontend   Branch: task/029-visual-system   Depends: 022
Contract: monochrome neutrals plus one accent the human chooses; tokens (colour, type scale, spacing, radii) live in `apps/app/src/components/theme.ts`, and every screen uses them, with no raw hex elsewhere. Shared building blocks go in `apps/app/src/components/`. The Today screen keeps all of card 022's behaviour and data contracts (`loadDay`, `updateLog`, `deleteLog`, `templateFromSlot`, `useUserId`); no math in the UI beyond display rounding. PRODUCT.md and DESIGN.md come from the impeccable skill. Spec: docs/PDR.md#21-mvp-features-must.
Accent: Signal blue `#5B9BFF` (chosen by the human from four rendered options, 7.1:1 on the near-black ground).
Revised look (human, from three reference images and an approved mockup): dark tiles on near-black, one cream card per screen (the calorie card: solid ring beside kcal left), sand for quiet emphasis, Signal blue only on the add button, over-target, errors and focus; week strip, floating tab bar. Meals follow card 030 (timed, numbered), so the Today contract is `loadDay`, `updateLog`, `deleteLog`, `retimeMeal`, `deleteMeal`, `templateFromMeal`. New dependency: `react-native-svg` for the rings (named in the PR).
Files to touch: `PRODUCT.md`, `DESIGN.md` (+ any sidecar the skill writes), `apps/app/src/components/**`, `apps/app/src/app/index.tsx`, `apps/app/src/app/sign-in.tsx` (restyle only, no behaviour change), `apps/app/src/app/_layout.tsx` (header styling and splash only; keep the `Stack.Protected` guards exactly), `apps/app/package.json` + `pnpm-lock.yaml` + `apps/app/assets/fonts/**` (only if a custom font is used; install with `npx expo install`)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `apps/app/src/auth.ts`, `packages/core/**`, `supabase/**`
Acceptance:
- [x] Accent chosen by the human from rendered options; all text and controls meet WCAG AA contrast
- [x] Today: kcal eaten/target/left readable at a glance; starting a meal and "Add food" per meal are the clear primary actions; over-target shows in the accent (or a defined warning tone), never colour alone
- [x] Every 022 behaviour still works (listed in the Contract); the sign-in screen and header match the new system
- [x] No raw hex outside `theme.ts`; one font family (or the system font), with a type scale from tokens
- [x] Screenshots at 360px and 1280px: populated day with targets, empty day, edit sheet, and sign-in (placeholder email only); `pnpm check` green
