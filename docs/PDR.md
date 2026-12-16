# PDR: Macro + Workout Tracker (codename **Kiln**)

Product Design & Requirements, plus the Claude Code + Antigravity build process.
Status: Draft v1 · 2026-12-06 · Owner: you (single user, personal app)

---

## 1. Product

### 1.1 Problem
Macro trackers and workout trackers are separate apps, usually ad-heavy or subscription-gated, and they don't talk to each other. You want one app that runs on your phone (at the gym or a meal) and on your desktop (planning, reviewing trends), with the same data on both.

### 1.2 Goals
| # | Goal | Success measure |
|---|------|-----------------|
| G1 | Log a meal in < 15 s | Barcode or recent food → 2 taps |
| G2 | Log a set in < 5 s mid-workout | Previous set prefilled, one tap to confirm |
| G3 | Same data on phone and desktop | Edit on one shows on the other in < 10 s when online |
| G4 | Works offline at the gym | All logging works with no signal; syncs later |
| G5 | See progress | Weekly macro adherence, bodyweight trend, PRs per lift |

### 1.3 Non-goals (v1)
Social features, coaching/AI meal plans, wearables/HealthKit, payments, multi-user, recipe import from URLs, apps store release. Each is a v2+ candidate, not scaffolded now.

### 1.4 Users
One: you. That removes auth complexity, roles, moderation, and scale concerns. Design for one, keep the schema per-user (`user_id` column) so adding people later is a policy change, not a rewrite.

---

## 2. Scope

### 2.1 MVP features (must)
**Nutrition**
- Daily targets: calories, protein, carbs, fat (manual, or computed from Mifflin-St Jeor BMR × activity factor).
- Food search: Open Food Facts (barcode + text, free, no key) and USDA FoodData Central (whole foods, free key).
- Barcode scan via camera.
- Custom foods and saved meals ("my usual breakfast").
- Log entries into timed meals (any number a day, numbered by start time); daily and per-meal totals vs. targets with remaining macros.
- Recents and favorites first in search.

**Training**
- Exercise library (seeded ~100 common lifts, user can add).
- Workout templates (e.g., Push/Pull/Legs) → start a session from a template.
- Session logging: sets × reps × weight, optional RPE, notes; previous performance shown inline.
- Rest timer with notification.
- PR detection (heaviest weight, best estimated 1RM via Epley `w × (1 + reps/30)`).

**Body + progress**
- Bodyweight log, 7-day moving average.
- Charts: weight trend, macro adherence per week, volume per muscle group per week, e1RM per lift.

**Platform**
- iOS + Android + desktop (browser/installed PWA). Offline-first. Sync when online. CSV export (your data is yours).

### 2.2 Should (v1.1)
Adaptive TDEE (back-calculate from intake vs. weight trend), plate calculator, supersets, unit toggle kg/lb, dark mode polish.

### 2.3 Could (v2)
HealthKit / Health Connect, Apple Watch set logging, photo-based food logging, native desktop wrapper (Tauri) if the PWA falls short.

---

## 3. Architecture

### 3.1 Stack (lazy-but-correct choice)
| Layer | Choice | Why |
|---|---|---|
| App | **Expo (React Native) + Expo Router, TypeScript** | One codebase → iOS, Android, Web. Web build = desktop app (installable PWA). |
| Local DB | **expo-sqlite** + **Drizzle ORM** | Offline-first; typed schema shared across the app. |
| Sync + backend | **Supabase** (Postgres, Auth, Row Level Security) | No server code to write. Free tier covers one user forever. |
| Validation / contracts | **Zod** schemas in `packages/core` | The single source of truth both agents code against. |
| Charts | victory-native (mobile) / same API on web, or Recharts on web only | Pick one during M3; don't add both. |
| Tests | **Vitest** for pure logic; **Maestro** for 3 mobile smoke flows; Playwright for web smoke | Logic is where bugs hide; UI gets smoke coverage only. |
| CI | GitHub Actions: typecheck, lint, test | Gate for both agents' PRs. |

Rejected: separate native apps (2× the code), Electron (heavy for a tracker), Flutter (fine, but TS lets both agents share Zod contracts with the backend), custom backend (Supabase covers it).

### 3.2 Repo layout
```
kiln/
  AGENTS.md            # shared rules for BOTH agents (≤ 80 lines)
  CLAUDE.md            # one line: @AGENTS.md
  .agent/rules/        # Antigravity rules → points at AGENTS.md
  docs/
    PDR.md             # this file
    decisions.md       # one-line ADRs: date · decision · why
    tasks/             # task cards (see §5.3)
  packages/core/       # pure TS: zod schemas, macro math, 1RM, PR logic, sync merge — 100% unit tested
  apps/app/            # Expo app (screens, components, hooks)
  supabase/            # migrations + RLS policies
```
`packages/core` has no React and no I/O. That's deliberate: agents can work on UI and logic in parallel against a stable contract, and the logic is cheap to test.

### 3.3 Data model (v1)
```
profile(user_id, sex, birth_year, height_cm, activity_factor, unit_pref, goal[cut|maintain|bulk], goal_rate_pct)
targets(user_id, effective_from, kcal, protein_g, carbs_g, fat_g)
food(id, user_id?, source[off|usda|custom], source_id, name, brand, serving_g, kcal, p, c, f per 100g)
meal_template(id, user_id, name) + meal_template_item(template_id, food_id, grams)
meal(id, user_id, date, minute_of_day[0-1439, local])
food_log(id, user_id, date, meal_id, food_id, grams)
bodyweight(id, user_id, date, kg)
exercise(id, user_id?, name, primary_muscle, equipment)
workout_template(id, user_id, name) + workout_template_item(template_id, exercise_id, order, target_sets, target_reps, target_kg?[0-2000])
session(id, user_id, started_at, ended_at, template_id?, notes)
set(id, session_id, exercise_id, order, reps, kg, rpe?, is_warmup)
```
Every row: `id uuid`, `updated_at`, `deleted_at` (soft delete) → sync is last-write-wins per row. Fine for one user on two devices. Store weight in kg; convert at display.
Server only: every table also has `synced_at timestamptz` (set by a trigger on each insert and update; the pull cursor, card 044). `food` and `exercise` hold the shared seed rows (`user_id` null), shipped as a migration.

### 3.4 Sync
Local SQLite is the source of truth for the UI. Background job (on sign-in, foreground, 2 s after a write) pulls rows with `synced_at > last_pull` (server clock, so a late-pushed offline edit isn't skipped), then pushes rows with `updated_at >= last_push`. LWW per row on `updated_at` (core `mergeRows`). `ponytail:` LWW loses a concurrent edit to the same row on two devices; acceptable for one user, move to per-field merge or PowerSync/ElectricSQL if it ever bites.

---

## 4. Milestones

| M | Deliverable | Exit criteria |
|---|---|---|
| M0 · Setup (½ day) ✅ done 2026-12-07 | Monorepo, Expo app boots on iOS sim + web, CI green, AGENTS.md, Supabase project + migrations | `pnpm check` passes in CI |
| M1 · Core logic ✅ done 2026-12-09 | `packages/core`: schemas, BMR/TDEE, macro totals, e1RM, PR detection, moving average, LWW merge | ≥ 95% branch coverage on core |
| M2 · Nutrition | Sign-in (emailed code), targets, food search (OFF + USDA), barcode, custom foods, meal templates, daily log | Log a scanned food offline in < 15 s |
| M3 · Training | Exercise library, templates, session logging, rest timer, PRs | Log a 5-exercise session offline |
| M4 · Sync + progress | Sync, charts, CSV export | Edit on phone appears on desktop |
| M5 · Polish | Empty states, a11y pass, perf on 1 year of fake data, PWA install | Maestro + Playwright smoke green |

---

## 5. Two-agent process: Claude Code + Antigravity

### 5.1 Who does what
Play to each tool's strengths and keep work in separate lanes so they never edit the same files at the same time.

| | **Claude Code** (terminal, Opus/Sonnet/Haiku) | **Antigravity** (agent-first IDE, Gemini; Agent Manager + browser agent) |
|---|---|---|
| Role | **Architect + logic + reviewer** | **UI builder + visual verifier** |
| Owns | `packages/core`, `supabase/`, sync, data layer, CI, task cards, PR review of Antigravity's work | `apps/app` screens & components, styling, navigation, chart rendering, browser-verified UI flows |
| Why | Strong at multi-file reasoning, refactors, test-first logic, precise diffs; subagents keep search out of the main context | Runs several agents in parallel from the Agent Manager; built-in browser agent can click through the web build and attach screenshots/recordings as proof; good at fast UI iteration |
| Also | Writes the failing tests that define "done" for logic | Reviews Claude's PRs from a second model family (catches different blind spots) |

Rule of thumb: **anything with a correct answer → Claude, tested. Anything you judge by looking at it → Antigravity, screenshotted.**

### 5.2 The loop (per task)
```
1. PLAN    Claude: write task card in docs/tasks/NNN-*.md (contract + acceptance criteria + files)
2. BUILD   Owner agent works on its own branch: task/NNN-slug
3. VERIFY  Owner runs `pnpm check`; UI tasks attach screenshot/recording (Antigravity artifact)
4. PR      Open PR linking the card. CI must be green.
5. REVIEW  The OTHER agent reviews the diff only (not the repo). Max one revision round.
6. MERGE   You merge. Claude appends any decision to docs/decisions.md.
```
You are the router: you decide which agent gets which card and you approve merges. Neither agent merges its own work.

### 5.3 Task card template (the main token saver)
```md
# 012 · Daily macro summary card
Owner: antigravity   Branch: task/012-macro-card   Depends: 007 (core totals)
Contract: import { summarizeDay, remaining } from '@kiln/core' (do not reimplement)
Files to touch: apps/app/components/MacroSummary.tsx, apps/app/app/(tabs)/today.tsx
Do not touch: packages/core/**
Acceptance:
- [ ] Shows kcal + P/C/F consumed vs target with remaining
- [ ] Over-target shown without red-alarm styling (amber)
- [ ] Works at 360px and 1280px wide; screenshot both
- [ ] `pnpm check` green
```
A card tells the agent exactly what to read and what "done" means, so it doesn't explore the repo to figure it out. That exploration is the biggest token cost in agentic coding.

### 5.4 Minimizing tokens without hurting quality

**Context hygiene (biggest wins)**
1. **Short shared `AGENTS.md` (≤ 80 lines).** It loads on every turn for both agents, so every line costs tokens on every request. Put commands, conventions, and "where things live" in it, nothing else. Link to the PDR instead of copying it.
2. **Task cards name files.** The agent reads 3 files instead of grepping 40.
3. **Contracts over code.** Agents import from `packages/core` types and Zod schemas; they don't read implementations. Types are the cheapest documentation.
4. **One task per session.** Claude: `/clear` between cards (use `/compact` only when you're mid-task). Antigravity: a new agent conversation per card. Old context is dead weight you pay for on every turn.
5. **Search in subagents.** In Claude, broad searches go to an Explore subagent that returns a conclusion, not file dumps.
6. **Diff-only review.** The reviewer gets `git diff main...task/NNN` + the card, not the repo.

**Model tiering**
| Work | Claude | Antigravity |
|---|---|---|
| Architecture, schema, sync, tricky bugs | Opus | Gemini Pro (high reasoning) |
| Normal features, reviews | Sonnet | Gemini Pro |
| Renames, boilerplate, test data, formatting | Haiku | Gemini Flash |

**Let machines check, not models**
- Typecheck, lint, and tests run in CI and locally (`pnpm check`). A failing test is a one-line signal; asking a model "does this look right?" costs thousands of tokens and is less reliable.
- Snapshot nothing. Unit test `core` heavily, smoke test UI lightly.

**Avoid waste patterns**
- No agent-generated docs nobody reads (READMEs per folder, change summaries). The git log and the card are the record.
- No "review the whole codebase" prompts. Review at milestone ends, scoped to that milestone's diff.
- Don't re-paste the PDR into prompts; point to `docs/PDR.md#section`.
- Cap revision rounds at one. If a second round is needed, the card was unclear: fix the card.

### 5.5 How the two agents improve each other's work
- **Cross-family review.** Claude and Gemini make different mistakes. Each reviews the other's PRs: Claude checks Antigravity's UI code for logic leaks, state bugs, and contract violations; Antigravity checks Claude's logic PRs for edge cases and runs the web build in its browser to confirm the feature actually works end to end.
- **Tests as the handshake.** Claude writes failing tests in `core` first (test-first); Antigravity builds UI against the now-green functions. Neither has to trust the other's prose.
- **Visual proof.** Antigravity attaches screenshots/recordings of the web build to UI PRs; Claude reviews those images instead of reasoning about JSX layout.
- **Decision log.** `docs/decisions.md` (one line per decision) keeps both agents from re-arguing settled choices, which saves tokens and prevents flip-flopping.
- **Disagreement rule.** If reviewers disagree, the one with a failing test or a screenshot wins. Otherwise you decide, in one line, logged.

### 5.6 Parallelism
- Antigravity's Agent Manager can run 2–3 UI cards at once **only if their `Files to touch` don't overlap**. Use git worktrees or separate branches.
- Claude runs one main session; it fans out subagents for search or independent review, not for writing overlapping code.
- Typical rhythm: Claude finishes the core functions + tests for a milestone → Antigravity builds 2–3 screens in parallel → cross-review → merge.

---

## 6. Quality bar
- `pnpm check` (tsc, eslint, vitest) green on every PR, enforced by CI.
- `packages/core`: ≥ 95% branch coverage; every formula has a test using a known worked example.
- Accessibility: tap targets ≥ 44px, labels on inputs, contrast AA, works with Dynamic Type / browser zoom.
- Data safety: soft deletes, RLS on every Supabase table (`user_id = auth.uid()`), CSV export works before launch.
- Performance: today screen renders in < 300 ms with 1 year of data.
- Security: zero open High findings at every milestone exit; rules in AGENTS.md §4, enforced by the RLS catalog guard and both reviewers.

## 7. Risks
| Risk | Mitigation |
|---|---|
| Food database gaps or wrong macros | Custom foods + edit any entry; prefer USDA for whole foods |
| expo-sqlite on web is less mature than native | Spike it in M0; fall back to IndexedDB adapter for web only if it fails |
| Agents edit the same files | File ownership in cards; separate branches; you merge |
| Context bloat over a long project | One card per session; short AGENTS.md; decisions log |
| Tool features change (both tools move fast) | Check each tool's docs for current rule-file locations and models at M0 |
| USDA API key leaks via the app bundle (M2) | Never `EXPO_PUBLIC_*`; food search goes through an authenticated Supabase Edge Function holding the key; zod-parse every OFF/USDA response |
| Web host serves the app without security headers (M2, Vercel) | `vercel.json` from the first deploy: CSP, COOP `same-origin` + COEP `require-corp` (expo-sqlite needs isolation; Safari lacks `credentialless`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS; `web-headers.test.ts` guards them |
| Session or local data exposed on a device (M4) | Native session in secure storage, Android `allowBackup: false`, local DB wiped on sign-out |
| CSV export opens formulas in a spreadsheet (M4) | Prefix cells starting with `= + - @` tab or CR with `'` |
| Strangers create accounts on the hosted project | Sign-ups off in the dashboard; the owner is invited; RLS confines any account to its own rows anyway |
| Unreviewed migration reaches prod | Deploy runs only on `main` via the `production` environment; `db` CI job tests every migration first |

---

## Appendix A · Starter `AGENTS.md`
```md
# Kiln: agent rules
Spec: docs/PDR.md. Decisions: docs/decisions.md (don't relitigate). Tasks: docs/tasks/.

## Commands
pnpm i · pnpm dev (Expo) · pnpm web · pnpm check (tsc + lint + test) · pnpm test core

## Layout
packages/core: pure TS logic + zod schemas. No React, no I/O. Owner: Claude.
apps/app: Expo screens/components. Owner: Antigravity.
supabase/: migrations + RLS. Owner: Claude.

## Rules
- Work only on files listed in your task card. Need another file? Say so in the PR.
- Import logic from @kiln/core; never reimplement math in UI.
- Weights stored in kg, energy in kcal; convert only at display.
- Every table: id uuid, user_id, updated_at, deleted_at. Soft delete only.
- New dependency? Justify it in the PR description in one line.
- Done = acceptance boxes checked + pnpm check green (+ screenshot for UI).
- Don't write summary docs or READMEs unless the card asks.
```
`CLAUDE.md` contains just `@AGENTS.md`. In Antigravity, add a workspace rule (`.agent/rules/`) that says "Follow AGENTS.md at the repo root", or point it there however the current version loads rules.

## Appendix B · First week
1. You: create the repo, Supabase project, USDA API key.
2. Claude: M0 scaffold, AGENTS.md, CI, task cards 001–010 for M1–M2.
3. Claude: M1 core logic, test-first.
4. Antigravity: M2 screens from cards, in parallel, with screenshots.
5. Cross-review, merge, update decisions.md.
