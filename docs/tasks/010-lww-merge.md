# 010 · Last-write-wins merge
Owner: claude   Branch: task/010-lww-merge   Depends: 005
Contract: pure functions in `packages/core/src/merge.ts`, generic over `type SyncRow = { id: string; updated_at: string; deleted_at: string | null }` so every table uses it. M4 sync calls this; it does no I/O. Spec: [docs/PDR.md#34-sync](../PDR.md#34-sync), decision log 2026-12-06 (LWW per row).
- `mergeRow(local, remote)`: the row with the later `updated_at` wins; a tie goes to `remote` (server is canonical). Compare as instants (`Date.parse`), not strings: Supabase sends `+00:00`, the app writes `Z`.
- `mergeRows(local[], remote[])` → `{ writeLocal: T[], push: T[] }`. Only-remote rows go to `writeLocal`; only-local rows go to `push`; for rows in both, the winner goes to whichever side lost. Identical rows go nowhere. A soft delete is just a row: it wins only when it is newer.
Files to touch: `packages/core/src/merge.ts`, `packages/core/src/merge.test.ts` (new)
Do not touch: `packages/core/src/index.ts`, any other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [ ] Newer local is pushed; newer remote is written locally; a tie writes remote locally
- [ ] `2026-12-07T10:00:00Z` and `2026-12-07T10:00:00+00:00` count as a tie, not as different times
- [ ] A newer tombstone (`deleted_at` set) beats an older edit, and a newer edit beats an older tombstone
- [ ] Rows only on one side end up on the other side; identical rows produce nothing
- [ ] Branch coverage ≥ 95%; `pnpm check` green
