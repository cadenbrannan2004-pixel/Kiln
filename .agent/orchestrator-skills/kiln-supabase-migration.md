# Skill · Kiln Supabase migration + RLS

- Check what is live first: Supabase MCP `list_migrations` / `list_tables` (read-only). Schema changes land only as files in `supabase/migrations/` via PR; never through MCP.
- Every table: `id uuid`, `user_id`, `updated_at`, `deleted_at`. Soft delete only.
- RLS on; `revoke all ... from public, anon, authenticated`; explicit grants with no DELETE. The catalog guard in `supabase/tests/rls_test.sql` fails CI otherwise.
- Policies scope every row to `auth.uid() = user_id`.
- Every numeric column has a finite upper and lower bound; text has a length cap (see the 2026-12-09 entry in `docs/decisions.md`). Mirror the bounds in the zod schema.
- Test: `npx supabase db start && supabase/tests/run.sh` (`UPDATE=1` to refresh a snapshot; then check every value by hand).
- Update `docs/PDR.md` §3.3 for any schema change. After merge, confirm the `deploy-db` workflow run or `list_migrations`.
