# Orchestrator skills

Short checklists the orchestrator pastes into a task prompt (Opus, Neon) when it hands out a card. They restate the rules in `AGENTS.md` for one kind of work; `AGENTS.md` wins if they ever disagree.

| Skill | Use when the card touches |
|---|---|
| `kiln-ui-screen.md` | `apps/app/src/app/**`, `apps/app/src/components/**`, `DESIGN.md` |
| `kiln-core-logic.md` | `packages/core/**` |
| `kiln-supabase-migration.md` | `supabase/migrations/**`, `supabase/tests/**`, `apps/app/src/data/**` schema |
| `kiln-neon-review.md` | any PR review (always sent to Neon) |

**Picking:** match the card's *Files to touch* against the table; include every skill that matches (a card can need two). Every review gets `kiln-neon-review.md`.

**Adding a skill:** one file, `kiln-<topic>.md`, a title line, then a flat checklist of what the agent must do or check, each item one line and testable. Link to `AGENTS.md`, `DESIGN.md` or `docs/PDR.md` sections instead of copying them. Add a row to the table above.
