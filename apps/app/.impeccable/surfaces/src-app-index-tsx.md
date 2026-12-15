---
version: 1
slug: "src-app-index-tsx"
primary_target: "src/app/index.tsx"
related_targets: []
---

# Today screen

Mode: Operate. One person logs food several times a day on a phone; the screen must answer "how much is left" and "start or add to a meal" at a glance.
Constraints: card 030's timed, numbered meals (`loadDay`, `updateLog`, `deleteLog`, `retimeMeal`, `deleteMeal`, `templateFromMeal`; `/search?meal=<id>` and `/search?date&at`), no-targets prompt to /targets. Accent: cream #ECE8DF on dark, on-cream-muted #625E57 on cream; no other hue (card 041).

## Direction contract

THESIS: Today is an instrument panel: one cream card carries the day's number, dark tiles carry everything else.
OWN-WORLD: Near-black board, dark rounded tiles, one cream card per screen, sand for quiet emphasis (times, macro rings, today's date), tabular numerals in the system sans. The accent (cream) only on the add button, over-target, errors and focus rings.
STORY: The lifter opens the app, reads what's left on the cream card, taps Start meal (stamped with now, or a time they pick) or Add food on an open meal, and is back to their day.
FIRST VIEWPORT: Large day title with calendar and cream + buttons; Mon–Sun strip with each day's kcal, the selected day in cream. Cream calorie card: solid ring on the left, kcal left on the right, Eaten / Target under it. Protein / carbs / fat as three dark tiles with sand rings. Then meals as tiles ("Meal n · 7:30 AM", subtotal; the latest expanded with entries, Add food, Save meal), then the cream Next meal card. Floating pill tab bar at the bottom.
Signature move: the cream calorie card against the dark board; over target flips its copy to "kcal over target" in on-cream-muted, never colour alone.
