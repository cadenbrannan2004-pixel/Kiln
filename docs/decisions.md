# Decisions (append-only, one line each: date · decision · why)

- 2026-12-06 · Expo + TS single codebase for iOS/Android/web(desktop) · one codebase, shared Zod contracts
- 2026-12-06 · Supabase for sync/auth · no server code to maintain
- 2026-12-06 · Last-write-wins per row sync · single user, two devices; revisit if conflicts bite
- 2026-12-06 · AGENTS.md is the single context hub; CLAUDE.md and .agent/rules point to it · one file to keep current
