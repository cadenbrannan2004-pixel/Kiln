# 009 · Bodyweight 7-day moving average
Owner: claude   Branch: task/009-moving-average   Depends: 005
Contract: pure function in `packages/core/src/trend.ts`, type `Bodyweight` from `./schemas`. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must).
- `movingAverage(rows: Bodyweight[], days = 7)` → `{ date, kg }[]`, one point per distinct date that has an entry, sorted ascending. Each point averages every non-deleted entry dated within the `days` calendar days ending on that date (calendar days, not the last N entries, so gaps don't stretch the window). Date math is on `YYYY-MM-DD` in UTC, never local time.
Files to touch: `packages/core/src/trend.ts`, `packages/core/src/trend.test.ts` (new)
Do not touch: `packages/core/src/index.ts`, any other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [ ] Entries 80, 81, 82 on days 1–3 give 80, 80.5, 81
- [ ] Window edge: with entries on day 1 and day 7, day 7's point includes day 1; with day 1 and day 8, day 8's point excludes it
- [ ] A 10-day gap: the point after the gap averages only itself
- [ ] Two entries on one date are both averaged in and give one output point
- [ ] Soft-deleted rows are ignored; unsorted input gives sorted output; empty input gives `[]`
- [ ] A window crossing a month and a year boundary (2026-12-29 → 2027-01-02) is correct
- [ ] Branch coverage ≥ 95%; `pnpm check` green
