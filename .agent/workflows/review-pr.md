---
description: Review a Claude PR per AGENTS.md §5 step 6 (diff + card only, check, browser verify, one comment)
---

Ask for the PR number if it was not given. Call it N and its branch `task/NNN-slug`.

1. Note the current branch, then `git fetch --prune && git switch --detach origin/task/NNN-slug && pnpm i --frozen-lockfile && pnpm check`. It must be green. If it is not, report the failing output.
2. Read only `docs/tasks/NNN-slug.md` and `git diff origin/main...origin/task/NNN-slug`. Do not explore the rest of the repo.
3. If the change affects what the app shows, run `pnpm web`, open it in the browser, and take screenshots at 360px and 1280px.
4. Check the diff against the card's acceptance list and AGENTS.md §4 Rules: RLS on every table, soft delete only, kg/kcal storage, no logic reimplemented outside `@liftlog/core`, no secrets committed, no AI/tool attribution anywhere. Security (§4): no server key in `EXPO_PUBLIC_*`, new tables revoke `public, anon, authenticated` and grant no DELETE, workflows keep SHA pins + minimal `permissions` + step-scoped secrets, external API data is zod-parsed.
5. Write the findings to a temp file outside the repo, then post exactly one review: `gh pr review N --comment --body-file <tmpfile>` (an inline `--body` lets the shell expand backticks and `$`). Each finding is `file:line · problem · fix`. If there are none, write "LGTM" and attach the screenshots.
6. `git switch -` back to the branch you started on.

Use `--comment`, never `--approve`: GitHub blocks approving your own PR, and the human merges. Do not push, commit, or merge. Do not sign the review or mention any AI or tool.
