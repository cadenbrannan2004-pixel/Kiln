# 012 · Auto-apply migrations on merge
Owner: claude   Branch: task/012-db-deploy   Depends: —
Contract: hosted Supabase (`hhoyueqefgwgsjbwlglo`) always matches `supabase/migrations/` on `main`. Agents never write to the hosted DB; merging a PR is the only way schema reaches it.
Files to touch: `.github/workflows/deploy-db.yml` (new), `AGENTS.md` (§2 Hosted Supabase line), `docs/decisions.md`
Do not touch: `supabase/migrations/**`, `.github/workflows/ci.yml`
Acceptance:
- [x] Repo secrets `SUPABASE_ACCESS_TOKEN` + `SUPABASE_DB_PASSWORD` set; the same credentials pass a local `supabase db push --remote=<ref> --dry-run` ("Remote database is up to date")
- [x] Workflow runs `supabase db push --remote=<ref> --yes` on push to `main` touching `supabase/migrations/**` (or itself), plus manual `workflow_dispatch`; one deploy at a time
- [x] After merge, the first run (triggered by this file) is green and reports the remote is up to date
- [x] `pnpm check` green
