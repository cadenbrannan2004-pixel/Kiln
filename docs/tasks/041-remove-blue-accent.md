# 041 · Remove the blue accent (warm neutral palette) + orchestrator skills scaffold
Owner: frontend   Branch: task/041-remove-blue-accent   Depends: 029, 034
Contract: no new colour. `accent` = `cream` #ECE8DF (16.2:1 on board, 14.4:1 on tile), `onAccent` = `onCream` #1A1917 (14.4:1 on cream), `accentOnCream` = `onCreamMuted` #625E57 (5.3:1 on cream). Everything reads the tokens in `apps/app/src/components/theme.ts`, so screens don't change. The focus ring keeps its 2px cream outline at 2px offset over a 6px `board` `boxShadow`, so it reads dark | cream | dark and separates from cream and dark fills on the board, tiles and the cream card. Icons keep card 034's geometry; the blue arc (and the favicon's blue arm) become `onCreamMuted`. PNGs rendered from SVG with headless Chrome; no render script or dependency committed.
Part 2 (low priority): `.agent/orchestrator-skills/` holds short checklists the orchestrator pastes into a task prompt by task type. Docs only; nothing reads them automatically.
Files to touch: `apps/app/src/components/theme.ts`, `apps/app/src/components/ui.tsx` (focus ring band), `DESIGN.md`, `.impeccable/design.json`, `apps/app/.impeccable/surfaces/src-app-index-tsx.md`, `apps/app/assets/icon.png`, `apps/app/assets/favicon.png`, `apps/app/assets/android-icon-foreground.png`, `apps/app/assets/splash-icon.png`, `apps/app/public/apple-touch-icon.png`, `.agent/orchestrator-skills/*.md` (new), `docs/decisions.md`, `AGENTS.md`, `docs/tasks/041-remove-blue-accent.md` (this card)
Do not touch: `apps/app/src/app/**` (PR #52 is open on `index.tsx` / `targets.tsx`), `packages/core/**`, `supabase/**`, `apps/app/assets/android-icon-monochrome.png` and `android-icon-background.png` (no blue in them)
Acceptance:
- [x] `git grep -inE "5B9BFF|2A62C9" apps/ DESIGN.md .impeccable/` prints nothing; no "Signal blue" left in DESIGN.md, `.impeccable/` or the Today surface file
- [x] The round "+" is a cream fill with a dark glyph; over target turns the macro ring cream (normal is sand) and the calorie card's ring and copy `onCreamMuted` with "kcal over target"; field errors and the focused border are cream
- [x] Keyboard focus ring is visible on the board, on dark tiles and on the cream card
- [x] `icon.png` 1024, `apple-touch-icon.png` 180, `android-icon-foreground.png` / `splash-icon.png` 1024 (transparent) and `favicon.png` 64 keep 034's geometry; only the former blue pixels change, to #625E57
- [x] One ADR line in `docs/decisions.md`
- [x] `.agent/orchestrator-skills/` has `README.md` plus `kiln-ui-screen.md`, `kiln-core-logic.md`, `kiln-supabase-migration.md`, `kiln-neon-review.md`
- [x] `pnpm check` green
- [x] (UI) screenshots at 360px and 1280px
- [ ] (Reviewer) icons and favicon inspected; Today, Targets and Workouts checked at 360px and 1280px
