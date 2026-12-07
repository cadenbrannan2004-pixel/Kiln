# Decisions (append-only, one line each: date · decision · why)

- 2026-12-06 · Expo + TS single codebase for iOS/Android/web(desktop) · one codebase, shared Zod contracts
- 2026-12-06 · Supabase for sync/auth · no server code to maintain
- 2026-12-06 · Last-write-wins per row sync · single user, two devices; revisit if conflicts bite
- 2026-12-06 · AGENTS.md is the single context hub; CLAUDE.md and .agent/rules point to it · one file to keep current
- 2026-12-06 · Schema deviations from PDR §3.3: every table gets id/user_id/updated_at/deleted_at (incl. profile, targets, *_item, sets); `session`/`set` → `workout_session`/`workout_set`; `order` → `position` · uniform sync + RLS, avoid SQL keywords
- 2026-12-06 · `food`/`exercise` rows with null user_id are shared seed data: readable by all, writable by none · seed once, no per-user copy
- 2026-12-06 · No DELETE grant on any table; deletes are `deleted_at` updates · enforces soft delete at the DB
- 2026-12-06 · pnpm with `node-linker=hoisted` · Expo/Metro monorepo resolution is most reliable with a flat node_modules
- 2026-12-06 · Kept Expo's generated `apps/app/AGENTS.md` (Expo API guidance) · nested; root AGENTS.md still wins on workflow
- 2026-12-06 · expo-sqlite + Drizzle on web kept (no IndexedDB fallback) · spike 001 works on web; needs COOP/COEP headers on any web host, and the DB must be opened with `openDatabaseAsync` (sync open throws on web until the worker loads)
- 2026-12-06 · Supabase auth session stored via `expo-sqlite/localStorage`, not AsyncStorage · reuses an existing dep
- 2026-12-06 · DB tests are psql snapshot diffs (`supabase/tests/run.sh`, sorted output) run in CI on `supabase db start` · no pgTAP dependency; a broken policy changes the snapshot
- 2026-12-06 · Agents hand reviews to each other directly via T3 Code chats after every push (AGENTS.md §5) · removes the human relay; PR comment keeps the record
- 2026-12-06 · `main` branch protection: PR required, `check` + `db` must pass, enforced for admins, 0 approvals, branches need not be up to date · solo human merger; agents can't approve, CI is the gate
- 2026-12-07 · Shared read-only Supabase MCP (`.mcp.json`, OAuth) for all agents · agents can see live schema/migrations; writes stay in migrations + PR
- 2026-12-07 · Migrations auto-apply to hosted Supabase on merge to `main` (GitHub Action, `supabase db push`; token + DB password as repo secrets) · hosted DB never drifts from `main`; the `db` CI job tests each migration before merge
- 2026-12-07 · Default macro split: protein 2.0 g/kg, fat 25% of kcal, carbs the rest (floored at 0) · simple, common lifting default; the user can still set targets by hand
