# 016 · Rename the app to Kiln
Owner: claude   Branch: task/016-rename-kiln   Depends: —
Contract: none (rename only, no logic change). Name check: no fitness or tracker app is called Kiln on the App Store or Google Play. An exact-name "Kiln" game exists, so the store listing title gets a subtitle at M4 (e.g. "Kiln: Lift & Macro Log"); the home-screen name stays "Kiln".
Files to touch: `package.json`, `pnpm-lock.yaml`, `packages/core/package.json`, `packages/core/src/index.ts`, `apps/app/package.json`, `apps/app/app.json`, `apps/app/src/app/index.tsx`, `apps/app/src/db/client.ts`, `supabase/config.jsonc`, `supabase/tests/run.sh`, `AGENTS.md`, `docs/PDR.md`, `docs/decisions.md`, `.claude/agents/card-writer.md`, `.claude/agents/pr-reviewer.md`, `.agent/workflows/review-pr.md`, this card
Do not touch: `supabase/migrations/**` (applied history), done cards 000–013 (records), `.github/**`
Acceptance:
- [x] `Liftlog`/`liftlog` → `Kiln`/`kiln` in every live file: package `@kiln/core`, Expo `name`/`slug`/`scheme`, local DB file `kiln.db`, Supabase local `project_id` + `kiln://` redirect, the DB-test container name, agent docs and the PDR
- [x] `git grep -i liftlog` only hits `supabase/migrations`, done cards and `docs/decisions.md`
- [x] Hosted project ref and the deploy workflow are unchanged
- [x] `pnpm check` green; `db` CI green (fresh `supabase_db_kiln` container)
- [ ] You, after merge: if the hosted Supabase Auth redirect list has `liftlog://`, add `kiln://` (Authentication → URL Configuration). Locally, run `npx supabase stop --project-id liftlog` once to drop the old containers
- [ ] You, optional: rename the GitHub repo and the local folder (see the PR)
