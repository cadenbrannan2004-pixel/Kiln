# 002 · Agent helpers: review + card-writing
Owner: claude   Branch: task/002-agent-helpers   Depends: 000
Contract: AGENTS.md §5 (loop steps 1 and 6)
Files to touch: `.claude/agents/pr-reviewer.md`, `.claude/agents/card-writer.md`, `.agent/workflows/review-pr.md`, `AGENTS.md` (§1, §2 layout), `docs/tasks/002-agent-helpers.md`
Do not touch: app, core, supabase
Acceptance:
- [x] Claude `pr-reviewer` subagent: diff + card only, runs `pnpm check`, posts one `gh pr review --comment`, never approves/pushes/merges
- [x] Claude `card-writer` subagent: writes cards from `_TEMPLATE.md` with non-overlapping file lists
- [x] Antigravity `/review-pr` workflow mirroring step 6
- [x] No AI attribution in any output these produce
- [ ] `pnpm check` green
