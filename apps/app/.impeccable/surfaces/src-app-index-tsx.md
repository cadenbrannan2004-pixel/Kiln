---
version: 1
slug: "src-app-index-tsx"
primary_target: "src/app/index.tsx"
related_targets: []
---

# Today screen

Mode: Operate. One person logs food several times a day on a phone; the screen must answer "how much is left" and "add food to this meal" at a glance.
Constraints: keep every card-022 behaviour (date prev/next/today, four slots with subtotals, edit/delete entry, save slot as meal, no-targets prompt to /targets, + Add to /search?slot&date). Accent chosen by the owner: Signal blue #5B9BFF.

## Direction contract

THESIS: Today is a meet attempt board: one huge number (kcal left) owns the screen and everything else is quiet. Refuses the category's ring-in-a-card plus stacked meal cards.
OWN-WORLD: Matte near-black board, an eight-step grey ramp as the only tones, near-white tabular numerals in the system sans, no cards and no borders. Signal blue only on + Add, the kcal bar, the over state and focus rings.
STORY: The lifter opens the app, reads what's left in one look, taps + Add under the meal they just ate, and is back to their day.
FIRST VIEWPORT: Date stepper top (prev / "Today · Fri 11 Dec" / next). "KCAL LEFT" label, then the left number at ~96px bold, "1,716 eaten of 2,600" under it, a 4px blue bar. Protein / carbs / fat in one row of three. Then Breakfast: name + subtotal, entry rows (name, grams muted, kcal right), blue "+ Add" pill and quiet "Save meal". Primary action: the per-slot + Add pill.
FORM: Attempt Board, position 4 on the grounded list (assigned by the roll). seed:8e8313e1f7d9eaa5
Signature move: the left number reads like the board's next attempt; over target flips it to "over" with a ▲ in blue. Raises: no boxes (metro); fixed grey ramp (exposure record); what's left stays visible (ticket wallet).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
