# 004 · M0 close-out: RLS tests in CI + cross-agent review handoff
Owner: claude   Branch: task/004-m0-closeout   Depends: 003
Contract: none (CI + docs only).
Files to touch: `.github/workflows/ci.yml`, `supabase/tests/run.sh` (new), `supabase/tests/*.expected` (new), `supabase/tests/*_test.sql` (header line only), `AGENTS.md`, `docs/decisions.md`
Do not touch: `supabase/migrations/**`, `apps/**`, `packages/**`
Acceptance:
- [x] `supabase/tests/run.sh` runs every `*_test.sql` in a rolled-back transaction on the local Supabase DB and diffs against a committed `.expected` snapshot
- [x] Snapshots reviewed: every PASS-CHECK shows its expected value; fk_test has exactly its 8 expected rejections
- [x] Negative check: disabling RLS on `bodyweight` locally makes `rls_test.sql` FAIL
- [x] CI `db` job: Supabase CLI 3.5.0 → `supabase db start` → `supabase/tests/run.sh`
- [x] AGENTS.md §5 documents the cross-agent review handoff; §1 lists the current review chats; M1 cards renumbered from 005
- [x] `pnpm check` green
