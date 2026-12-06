# 000 · M0 setup
Owner: claude   Branch: task/000-m0-setup   Depends: —
Contract: none yet (`@liftlog/core` exports nothing until M1).
Files to touch: root config (`package.json`, `pnpm-workspace.yaml`, `.npmrc`, `eslint.config.js`, `.gitignore`), `.github/workflows/ci.yml`, `apps/app/**`, `packages/core/**`, `supabase/**`, `docs/decisions.md`, `AGENTS.md` §1 + §3
Do not touch: `docs/PDR.md`
Acceptance:
- [x] pnpm workspace: `apps/app` (Expo SDK 58 + Expo Router) and `packages/core` (`@liftlog/core`, zod + vitest)
- [x] App bundles for web and iOS (`expo export`)
- [x] `pnpm check` = typecheck + eslint + vitest, run by CI on PRs and main
- [x] `supabase/migrations`: v1 schema, RLS on every table, no DELETE grant
- [ ] App boots on iOS simulator / device (human: needs Xcode or Expo Go)
- [ ] expo-sqlite on web spike → moved to card 001
- [ ] `pnpm check` green in CI
