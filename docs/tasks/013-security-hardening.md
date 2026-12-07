# 013 · Security hardening (from the 2026-12-07 security review)
Owner: claude   Branch: task/006-targets (shipped in PR #10 at the user's request)   Depends: 012
Contract: zero open High findings. H1: prod DB credentials reachable from any branch or third-party action. H2: open sign-ups on the hosted single-user project.
Files to touch: `.github/workflows/ci.yml`, `.github/workflows/deploy-db.yml`, `.github/dependabot.yml` (new), `apps/app/src/db/supabase.ts`, `supabase/tests/rls_test.sql`, `supabase/tests/rls_test.expected`, `AGENTS.md`, `docs/PDR.md`, `docs/decisions.md`, `.claude/agents/pr-reviewer.md`, `.agent/workflows/review-pr.md`
Do not touch: `supabase/migrations/**` (DB value bounds are card 014), `supabase/config.jsonc` (local only)
Acceptance:
- [x] Both workflows: top-level `permissions: contents: read`, `timeout-minutes` on every job, every action pinned to a full SHA with a version comment; Dependabot watches `github-actions`
- [x] Deploy job: `environment: production` + `if: github.ref == 'refs/heads/main'`; secrets only on the `supabase db push` step
- [x] GitHub `production` environment exists with a `main`-only branch policy and holds both secrets
- [x] supabase-js uses `flowType: 'pkce'`
- [x] `rls_test.sql` catalog guard: every `public` table has RLS, nothing for `anon`/PUBLIC, no DELETE/TRUNCATE for `authenticated`; proven by a throwaway table that trips all three lines; `supabase/tests/run.sh` green
- [x] Security rules in AGENTS.md §4, PDR §6/§7 (risk row per future trap), both reviewer checklists, decisions log
- [ ] Human: sign-ups off + SSL enforcement in the Supabase dashboard
- [x] After merge: the `Deploy migrations` run on `production` is green, then the repo-level `SUPABASE_*` secrets are deleted (verified by a second run with only environment secrets)
- [x] `pnpm check` green
