---
description: Review a Claude PR per AGENTS.md §5 step 6 (diff + card only, check, browser verify, one comment)
---

Ask for the PR number if it was not given. Call it N and its branch `task/NNN-slug`.

1. `git fetch && git checkout task/NNN-slug && pnpm i --frozen-lockfile && pnpm check`. It must be green. If it is not, report the failing output.
2. Read only `docs/tasks/NNN-slug.md` and `git diff main...task/NNN-slug`. Do not explore the rest of the repo.
3. If the change affects what the app shows, run `pnpm web`, open it in the browser, and take screenshots at 360px and 1280px.
4. Check the diff against the card's acceptance list and AGENTS.md §4 Rules: RLS on every table, soft delete only, kg/kcal storage, no logic reimplemented outside `@liftlog/core`, no secrets committed, no AI/tool attribution anywhere.
5. Post exactly one review: `gh pr review N --comment --body "<findings>"`. Each finding is `file:line · problem · fix`. If there are none, write "LGTM" and attach the screenshots.

Use `--comment`, never `--approve`: GitHub blocks approving your own PR, and the human merges. Do not push, commit, or merge. Do not sign the review or mention any AI or tool.
