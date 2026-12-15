# Skill · Neon PR review

Follows `.agent/workflows/review-pr.md`.

- Review in a throwaway worktree or detached checkout of `origin/task/NNN-slug`; never switch another agent's checkout.
- Read only the card and `git diff origin/main...origin/task/NNN-slug`. Every changed file is in the card's *Files to touch* or named in the PR.
- `pnpm i --frozen-lockfile && pnpm check` must be green on the PR head.
- DB changes: `npx supabase db start && supabase/tests/run.sh`; RLS on, no DELETE grant, finite bounds.
- UI changes: `pnpm web`, check at 360px and 1280px in the browser, keyboard focus visible, contrast AA.
- Check `AGENTS.md` §4: no secrets, no `EXPO_PUBLIC_*` server keys, kg/kcal storage, no logic outside `@kiln/core`, no AI or tool attribution anywhere.
- Post one PR comment (`gh pr review N --comment --body-file <tmp>`), findings as `file:line · problem · fix` or "LGTM" with screenshots. Never approve or merge.
- Send the same summary to the author's chat and the orchestrator thread.
