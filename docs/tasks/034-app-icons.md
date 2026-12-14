# 034 · Kiln app and browser icons (Option C, cream card mark)
Owner: frontend   Branch: task/034-app-icons   Depends: 029
Contract: colors from `apps/app/src/components/theme.ts` (`cream` #ECE8DF, `onCream` #1A1917, `creamTrack` rgba(26,25,23,0.12), accent blue #2A62C9). Mark on a 128×128 viewBox: ring `r=44` stroke 6 in `creamTrack`; blue arc `M64 20 A44 44 0 0 1 105 48` (round cap); "K" stem `x=42 y=38 w=12 h=52 rx=3`, arm `M58 63 L80 38 H92 L68 65 Z`, leg `M56 64 L66 59 L90 90 H76 L56 64 Z`. Favicon uses a heavier "K" (stem `x=34 y=26 w=18 h=76 rx=4`, blue arm `M56 62 L86 26 H102 L68 65 Z`, leg `M54 64 L67 57 L100 102 H80 L54 64 Z`) so it reads at 16px. PNGs rendered from SVG with headless Chrome; no render script or dependency is committed.
Files to touch: `apps/app/assets/icon.png`, `apps/app/assets/favicon.png`, `apps/app/assets/android-icon-foreground.png`, `apps/app/assets/android-icon-background.png`, `apps/app/assets/android-icon-monochrome.png`, `apps/app/assets/splash-icon.png`, `apps/app/public/apple-touch-icon.png` (new), `apps/app/app.json`, `AGENTS.md`, `docs/tasks/034-app-icons.md` (this card)
Do not touch: `packages/core/**`, `apps/app/src/**`, `supabase/**`, `vercel.json`
Acceptance:
- [x] `icon.png` 1024×1024: cream background, ring, blue arc on the top right, dark "K"
- [x] `favicon.png` 64×64 with the heavier favicon "K"; `expo export --platform web` emits a same-origin `/favicon.ico` linked from `index.html` (inside the CSP's `img-src 'self'`)
- [x] `public/apple-touch-icon.png` 180×180 is served at `/apple-touch-icon.png`, where iOS looks for it by convention
- [x] Android adaptive: foreground is the mark on transparent, inside the 66% safe zone (ring outer diameter ~59% of the canvas); background is solid cream; monochrome is a white/alpha silhouette of ring and "K"; `android.adaptiveIcon.backgroundColor` is `#ECE8DF`
- [x] `splash-icon.png` is the Kiln mark; no generic Expo artwork remains in `apps/app/assets/`
- [x] `pnpm check` green
- [ ] (Reviewer) icons inspected; favicon checked in a browser tab at 360px and 1280px
