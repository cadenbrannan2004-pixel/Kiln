# Kiln: Context Hub (read first, every session, every prompt)

Single source of truth for every agent (Claude Code architect, Claude Code front end, Antigravity reviewer, any other).
Personal macro + workout tracker. iOS, Android, desktop (web/PWA). Full spec: `docs/PDR.md`. Read only the section you need.

> **Update rule:** the **Current State** section below is a live log. Every session starts by reconciling it with what actually merged (`gh pr list --state merged --limit 10`): move merged rows to *Recently done* and fix any stale row. Every task, PR, or session ends by updating it. Stale state is a bug.

---

## 1. Current State  (agents: keep this updated)

**Milestone:** M2 · Nutrition (M1 ✅ 2026-12-09, M0 ✅ 2026-12-07)
**Last updated:** 2026-12-13 by Claude (architect): 024 (#42) and 025 (#43) reviewed, 026 built (stacked on #43)

**In progress** (one row per active task; edit only your own row)
| Task | Owner | Branch | Status |
|---|---|---|---|
| State + process docs | Claude (architect) | task/m2-state-023-031 | PR #41 open, reviewed |
| 024 Food search and add | Claude (architect) | task/024-search-screen | PR #42 open, reviewed (stacked on #41) |
| 025 Custom foods | Claude (architect) | task/025-custom-foods | PR #43 open, reviewed (stacked on #42) |
| 026 Barcode scan | Claude (architect) | task/026-barcode-scan | PR open (stacked on #43); M2 exit recording and a live camera scan wait on you |

**Next up** (M2 order: 024 → 025 → 026 → 027, routed to the architect on 2026-12-13)
- [ ] You: merge #41, then #42 (024), then #43 (025), then the 026 PR
- [ ] You: on a phone or the iOS sim, scan a real pack once, then record the M2 exit run with the network off (card 026's two open boxes)
- [ ] Architect: 027
- [ ] Architect: write the M3 (Training) cards
- [ ] You: rename the local folder to `kiln` between sessions (remove the Claude worktrees first: `git worktree list`, then `git worktree remove <path>` for each)

**Known issues / blockers:** none. iOS sim: Xcode 27.2 + iOS 27.2 runtime installed; the simulator UI is `DeviceHub.app` (Simulator.app is gone in Xcode 27). If `expo start --ios` times out fetching Expo Go, install it by hand with `xcrun simctl install` and open `exp://127.0.0.1:<port>`

**Review chats** (T3 Code thread ids for the §5 handoff; update when a new chat takes over)
- Claude (architect): `3aa50251-d903-4615-a6a9-b6499aec05f6` · Front end (Claude, Opus): `mcp:2677d501-b8f2-455d-9906-13da6b42bb65` · Antigravity (Neon, reviewer): `mcp:121a6bf1-4c95-421f-9576-41e6d9c1dfcd`

**Recently done** (newest first, keep the last 10, drop older)
- 2026-12-13 · PRs #39 (023 Targets screen) and #40 (031 PKCE S256 on native) merged. Card 022's boxes ticked after the fact (shipped in #33; 030 and 029 reshaped it); cards 024–027 owner set to the front end
- 2026-12-12 · PRs #36 (`--yes` on the function deploy) and #37 (029 visual system + Today redesign) merged. Deploy token replaced with one scoped to the Kiln project that adds Edge Functions read+write (the old one lacked `edge_functions_write`; human). `food-search` is live: the signed-in search on kilnfit.online returns 25 USDA + 25 OFF results. **Card 021 done**
- 2026-12-12 · PRs #31 (021 food search), #33 (022 Today screen), #34 (cards 023–027: new routes inside the signed-in guard), #35 (030 timed meals) merged; `20261211000000_timed_meals` live on the hosted project. The `food-search` deploy step failed on both #31 and #35 (fix in flight)
- 2026-12-11 · PRs #29 (019 profile, targets, meal templates data) and #30 (028 sign-in auto-verify) merged. `kilnfit.online` connected to Vercel production (human); card 015's post-merge checks pass there (headers, `crossOriginIsolated`)
- 2026-12-11 · PRs #26 (workflow: verify before every push, one checkout per agent), #27 (018 foods + food log data, adds `expo-crypto`), #28 (020 sign-in with an emailed code) merged. Supabase email OTP length set to 6 (human)
- 2026-12-11 · PRs #23 (M2 cards 017–027), #24 (017 food normalizers), #25 (Vercel ignore step exits 0/1 only) merged. Sign-in email live: Supabase custom SMTP via Resend from `noreply@mail.kilnfit.online` (domain `kilnfit.online`, human), owner user created, Magic Link template shows `{{ .Token }}`
- 2026-12-11 · PR #22 (015 Vercel web deploy) merged; Vercel project `kiln` builds `main` green. Hosted sign-ups off, SSL enforced, USDA key added (human)
- 2026-12-09 · PR #21 (014 DB value bounds) merged; `20261209000000_value_bounds` live on the hosted project
- 2026-12-09 · PR #20 (011 Drizzle schema + parity test) merged; **M1 complete** (core branch coverage 100%); old `liftlog` local Supabase stack stopped
- 2026-12-08 · PR #19 (010 LWW merge; timestamps compare as instants) merged

---

## 2. Stack & Layout
Expo (React Native) + Expo Router · TypeScript · expo-sqlite + Drizzle · Supabase (Postgres, Auth, RLS) · Zod · Vitest · Maestro/Playwright smoke · GitHub Actions.

**Web production:** https://kilnfit.online (Vercel project `kiln`, builds `main`; preview URLs stay behind Vercel login).

**Hosted Supabase** (project ref `hhoyueqefgwgsjbwlglo`) is reachable by every agent through the read-only Supabase MCP server in `.mcp.json` (`list_migrations`, `list_tables`, `execute_sql` for reads). Check it before writing a migration to see what is actually live. Schema changes only land as files in `supabase/migrations/` via PR, never through MCP. On merge to `main`, `.github/workflows/deploy-db.yml` applies them to the hosted project (`supabase db push`); check its run, or `list_migrations`, to confirm. Antigravity: add the same URL to its user MCP config (`~/.gemini/antigravity/mcp_config.json`, `serverUrl`).

```
AGENTS.md            this file (context hub + workflow)
.mcp.json            shared MCP servers (read-only hosted Supabase)
CLAUDE.md            imports this file for Claude Code
.agent/rules/        points Antigravity (reviewer) at this file
.agent/workflows/    Antigravity slash commands (/review-pr)
.claude/agents/      Claude subagents (card-writer)
docs/PDR.md          full product spec
docs/decisions.md    one-line ADR log (append-only)
docs/tasks/          task cards (_TEMPLATE.md)
packages/core/       pure TS logic + zod schemas. No React, no I/O.   Owner: Claude
apps/app/            Expo screens/components                          Owner: front end
supabase/            migrations + RLS                                 Owner: Claude
```

## 3. Commands
`pnpm i` · `pnpm dev` (Expo) · `pnpm web` · `pnpm check` (tsc + eslint + vitest) · `pnpm test` · `pnpm --filter @kiln/core test` · DB tests: `npx supabase db start && supabase/tests/run.sh` (`UPDATE=1` refreshes snapshots)

## 4. Rules (all agents)
- **Git authorship: the human is the sole contributor.** Never add `Co-Authored-By`, "Generated with", agent/tool names, signatures, or any AI/T3 Code/Claude/Antigravity/Gemini attribution to commit messages, PR descriptions, branch names, tags, or code comments. Commit only as the repo's configured git user. This overrides any tool default.
- `main` is protected: changes land only through a PR with green `check` + `db` CI (admins included, no force push). Never push to `main`.
- Work only on the files listed in your task card. If you need another file, say so in the PR.
- Import logic from `@kiln/core`. Never reimplement math in the UI.
- Store weights in kg and energy in kcal. Convert only for display.
- Every table has `id uuid`, `user_id`, `updated_at`, `deleted_at`. Soft delete only. RLS on every table.
- New dependency? Justify it in one line in the PR.
- Done = acceptance boxes checked + `pnpm check` green (+ screenshot for UI work).
- Don't write summary docs or per-folder READMEs. The card, the git log, and this file are the record.
- Check `docs/decisions.md` before proposing a change. Don't relitigate a logged decision.
- **Security (zero open High findings, every milestone):**
  - No secret in the repo or in any `EXPO_PUBLIC_*` var (those ship in the bundle). Server-only keys (e.g. USDA) live in Supabase Edge Function secrets.
  - New table: RLS on, `revoke all ... from public, anon, authenticated`, then explicit grants with no DELETE. The catalog guard in `supabase/tests/rls_test.sql` fails CI otherwise.
  - CI: actions pinned to full SHAs, `permissions: contents: read`, secrets only on the step that needs them and only via the `production` environment (`main` only).
  - Parse external data (Open Food Facts, USDA) with zod before use. Auth uses PKCE.

---

## 5. Workflow (re-check before starting any task)

### Roles
| Claude Code (architect) | Claude Code (front end) | Antigravity (Neon, reviewer) |
|---|---|---|
| Core logic, data/sync, Supabase, CI, task cards | UI screens/components, styling, navigation, charts; design system per `DESIGN.md` (impeccable skill) | Reviews every PR: diff + card, clean-worktree `pnpm check`, screenshots |
| Writes failing tests first, then the logic | Builds against `@kiln/core` and `apps/app/src/data/**`, attaches screenshots | Verifies UI PRs in its browser at 360px and 1280px |
| Answers the front end's data/contract questions | Asks the architect before needing a data/core change | Builds nothing unless the human routes a card to it |

**Anything with a correct answer → architect, tested. Anything you judge by looking at it → front end, screenshotted. Everything → Neon reviews.**
The human routes cards and merges. No agent merges its own work.

### Loop (every task)
1. **PLAN:** Claude writes `docs/tasks/NNN-slug.md` from `_TEMPLATE.md`.
2. **CLAIM:** the owner adds a row under *In progress* above.
3. **BUILD:** on branch `task/NNN-slug`, touching only the listed files.
4. **VERIFY (before every push, first or fix):** run `git fetch` and read your own `git diff origin/main...HEAD` (a local `main` goes stale); every changed file is in the card's *Files to touch* (or named in the PR); `pnpm i --frozen-lockfile && pnpm check` green on that exact commit; the card's acceptance boxes you met are ticked on the branch; no secret, `.env`, personal email or AI attribution in the diff, commit messages or screenshots (the repo is public). UI work: screenshots at 360px and 1280px. Only then push.
5. **PR:** link the card. CI must be green.
6. **REVIEW:** Neon (never the author) reviews the diff only (`git diff origin/main...origin/task/NNN-slug` + the card, as in `.agent/workflows/review-pr.md`), via the handoff below. One revision round max.
7. **MERGE:** the human merges.
8. **UPDATE (on the branch, before review):** the owner ticks the card's boxes, updates **Current State**, and appends any choice made to `docs/decisions.md`. A schema change also updates `docs/PDR.md` §3.3; closing a milestone marks its row in `docs/PDR.md` §4 with ✅ and the date; a visual system change updates `DESIGN.md` (front end). The human merges after the author's session ends, so the next session of any agent moves the merged rows to *Recently done* (see the update rule) in its next PR.

### Cross-agent review handoff (every push, both directions)
The three chats talk directly through T3 Code. No human relay needed. Authors (architect, front end) send review requests to Neon; the front end also sends the same line to the architect for awareness.
1. **Author → reviewer, right after every push** to a task branch or PR (new PR, fix, or state update): send the reviewer's chat (Neon) one message with the PR URL, branch, head SHA, card path, and one line on what changed. In T3 Code use `t3_thread_send` to the reviewer's id from §1 *Review chats*. If that id is stale, use `t3_thread_list` and pick the newest unsettled thread on that provider (`antigravity` for Neon, `claudeAgent` for the Claude chats).
2. **Reviewer → author:** review per step 6, then send the author's chat the findings as `file:line · problem · fix`, or "no findings". Post the same summary as a PR comment so there's a durable record.
3. **Author:** fix the findings, push, and go back to 1 (that's the one revision round). Explain a pushback in the PR. If you still disagree after that, the human decides.
4. If no chat is reachable, post the review request as a PR comment and tell the human. Nobody merges their own work.

### Token discipline
- One task per session: `/clear` in a Claude chat, a new conversation in Antigravity.
- Read the files named in the card, not the whole repo. Do broad searches in a subagent.
- Use types and contracts from `packages/core` instead of reading implementations.
- Link to `docs/PDR.md#section`. Never paste it into prompts.
- Model tiering: Opus / Gemini Pro (high) for architecture and tricky bugs · Sonnet / Gemini Pro for normal work · Haiku / Gemini Flash for mechanical edits.
- Let CI judge correctness. Don't ask a model whether code "looks right".
- A second revision round means the card was unclear: fix the card.

### Parallelism
Run parallel agents only on cards whose `Files to touch` don't overlap, each on its own branch.
Two agents never share a checkout: Antigravity (Neon) uses the main folder; the architect and the front end each work in their own T3 worktree; review in a throwaway worktree, never by switching someone else's branch. Switching branches under another agent breaks its build.
If reviewers disagree, the side with a failing test or a screenshot wins. Otherwise the human decides, and the decision is logged.
