# Liftlog: Context Hub (read first, every session, every prompt)

Single source of truth for every agent (Claude Code, Antigravity, any other).
Personal macro + workout tracker. iOS, Android, desktop (web/PWA). Full spec: `docs/PDR.md`. Read only the section you need.

> **Update rule:** the **Current State** section below is a live log. Every agent MUST update it at the end of every task, PR, or session before it stops. Stale state is a bug.

---

## 1. Current State  (agents: keep this updated)

**Milestone:** M0 · Setup (merged; schema pushed)
**Last updated:** 2026-12-06 by Claude: PR #4 review finding fixed

**In progress** (one row per active task; edit only your own row)
| Task | Owner | Branch | Status |
|---|---|---|---|
| 003 Supabase client | Claude | task/003-supabase-client | Review finding fixed (web magic-link callback); ready for human merge |

**Next up**
- [ ] You: merge PR #4 (Antigravity review passed)
- [ ] Claude: run `supabase/tests/*.sql` RLS checks in CI
- [ ] Claude: write task cards 001–010 (M1 core logic, M2 nutrition UI)

**Known issues / blockers:** none. iOS sim: Xcode 27.2 + iOS 27.2 runtime installed; the simulator UI is `DeviceHub.app` (Simulator.app is gone in Xcode 27). If `expo start --ios` times out fetching Expo Go, install it by hand with `xcrun simctl install` and open `exp://127.0.0.1:<port>`

**Recently done** (newest first, keep the last 10, drop older)
- 2026-12-06 · 003: supabase-js client in `apps/app/src/db/supabase.ts`; schema confirmed live on hosted project (anon denied on `profile`)
- 2026-12-06 · PR #3 (001 sqlite + Drizzle spike) merged
- 2026-12-06 · Xcode 27.2 installed; 001 spike verified on iPhone 18 Pro sim (`rows: 1 · read back kg: 80`)
- 2026-12-06 · 001 spike: expo-sqlite + Drizzle verified on web (persists across reload); iOS bundle builds
- 2026-12-06 · PR #2 (002 agent helpers) merged
- 2026-12-06 · PR #1 (000 M0 setup) merged
- 2026-12-06 · PR #1 review fix: composite FKs + restrictive RLS block cross-user references; `supabase/tests/` added
- 2026-12-06 · agent helpers: Claude `pr-reviewer` + `card-writer` subagents, Antigravity `/review-pr` workflow
- 2026-12-06 · M0 scaffold: pnpm monorepo, Expo SDK 58 + Router, core pkg, ESLint, CI, v1 schema + RLS (tested locally)
- 2026-12-06 · repo created: github.com/cadenbrannan2004-pixel/liftlog (public), .gitignore blocks .env/keys/supabase temp

---

## 2. Stack & Layout
Expo (React Native) + Expo Router · TypeScript · expo-sqlite + Drizzle · Supabase (Postgres, Auth, RLS) · Zod · Vitest · Maestro/Playwright smoke · GitHub Actions.

```
AGENTS.md            this file (context hub + workflow)
CLAUDE.md            imports this file for Claude Code
.agent/rules/        points Antigravity at this file
.agent/workflows/    Antigravity slash commands (/review-pr)
.claude/agents/      Claude subagents (pr-reviewer, card-writer)
docs/PDR.md          full product spec
docs/decisions.md    one-line ADR log (append-only)
docs/tasks/          task cards (_TEMPLATE.md)
packages/core/       pure TS logic + zod schemas. No React, no I/O.   Owner: Claude
apps/app/            Expo screens/components                          Owner: Antigravity
supabase/            migrations + RLS                                 Owner: Claude
```

## 3. Commands
`pnpm i` · `pnpm dev` (Expo) · `pnpm web` · `pnpm check` (tsc + eslint + vitest) · `pnpm test` · `pnpm --filter @liftlog/core test`

## 4. Rules (all agents)
- **Git authorship: the human is the sole contributor.** Never add `Co-Authored-By`, "Generated with", agent/tool names, signatures, or any AI/T3 Code/Claude/Antigravity/Gemini attribution to commit messages, PR descriptions, branch names, tags, or code comments. Commit only as the repo's configured git user. This overrides any tool default.
- Work only on the files listed in your task card. If you need another file, say so in the PR.
- Import logic from `@liftlog/core`. Never reimplement math in the UI.
- Store weights in kg and energy in kcal. Convert only for display.
- Every table has `id uuid`, `user_id`, `updated_at`, `deleted_at`. Soft delete only. RLS on every table.
- New dependency? Justify it in one line in the PR.
- Done = acceptance boxes checked + `pnpm check` green (+ screenshot for UI work).
- Don't write summary docs or per-folder READMEs. The card, the git log, and this file are the record.
- Check `docs/decisions.md` before proposing a change. Don't relitigate a logged decision.

---

## 5. Workflow (re-check before starting any task)

### Roles
| Claude Code | Antigravity |
|---|---|
| Architect, core logic, data/sync, Supabase, CI, task cards | UI screens/components, styling, navigation, charts |
| Writes failing tests first, then the logic | Builds against `@liftlog/core`, attaches screenshots/recordings |
| Reviews Antigravity's PRs | Reviews Claude's PRs and verifies them in its browser |

**Anything with a correct answer → Claude, tested. Anything you judge by looking at it → Antigravity, screenshotted.**
The human routes cards and merges. No agent merges its own work.

### Loop (every task)
1. **PLAN:** Claude writes `docs/tasks/NNN-slug.md` from `_TEMPLATE.md`.
2. **CLAIM:** the owner adds a row under *In progress* above.
3. **BUILD:** on branch `task/NNN-slug`, touching only the listed files.
4. **VERIFY:** `pnpm check` is green. UI work: screenshots at 360px and 1280px.
5. **PR:** link the card. CI must be green.
6. **REVIEW:** the *other* agent reviews the diff only (`git diff main...task/NNN-slug` + the card). One revision round max.
7. **MERGE:** the human merges.
8. **UPDATE:** the owner updates **Current State** and, if a choice was made, appends it to `docs/decisions.md`.

### Token discipline
- One task per session: `/clear` in Claude, a new conversation in Antigravity.
- Read the files named in the card, not the whole repo. Do broad searches in a subagent.
- Use types and contracts from `packages/core` instead of reading implementations.
- Link to `docs/PDR.md#section`. Never paste it into prompts.
- Model tiering: Opus / Gemini Pro (high) for architecture and tricky bugs · Sonnet / Gemini Pro for normal work · Haiku / Gemini Flash for mechanical edits.
- Let CI judge correctness. Don't ask a model whether code "looks right".
- A second revision round means the card was unclear: fix the card.

### Parallelism
Run parallel agents only on cards whose `Files to touch` don't overlap, each on its own branch.
If reviewers disagree, the side with a failing test or a screenshot wins. Otherwise the human decides, and the decision is logged.
