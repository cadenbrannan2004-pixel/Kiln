# Skill · Kiln core logic (`@kiln/core`)

- Pure TypeScript: no React, no I/O, no clock or randomness unless passed in.
- Write the failing Vitest test first, then the logic. Keep branch coverage at or above 95% (`packages/core` threshold).
- Contracts are Zod schemas; export the schema and its inferred type. Parse external data (USDA, Open Food Facts) before use.
- Units: weights in kg, energy in kcal, everywhere inside core. Conversions are separate, tested functions.
- Numeric inputs have finite bounds matching the DB limits in `docs/decisions.md` (2026-12-09 entry); reject NaN and Infinity.
- Each public function gets at least one worked example as a test with hand-checked numbers (cite the formula source in a comment).
- Run `pnpm --filter @kiln/core test`, then `pnpm check`.
