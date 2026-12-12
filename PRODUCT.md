# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

One Expo codebase ships to iOS, Android and the web with the same Kiln design everywhere; it does not adopt each OS's native visual language. Phone first.

## Users
One person today (the owner), possibly a few more later. They lift and track macros, and log food on their phone several times a day, usually right after eating. Desktop is occasional.

## Product Purpose
Kiln is a personal macro and workout tracker. Nutrition first (M2): set daily targets, find or create foods, log them into timed, numbered meals, and see totals against targets. Success is a day logged completely with almost no effort.

## Positioning
Built for one lifter, not a platform: no social feed, no ads, no upsell. Offline-first, and the data stays theirs (CSV export).

## Operating Context
Used in short bursts: open, log a meal, glance at what's left, close. Often one-handed, mid-day, in varied light. Full spec: `docs/PDR.md`.

## Capabilities and Constraints
- Today screen: week strip and calendar to pick a day, any number of meals ("Meal n", stamped with the time it starts or a time the user picks, numbered in time order) with subtotals, add food per meal, change a meal's time or delete it, edit grams/meal or delete an entry, save a meal as a template, prompt to set targets when none exist.
- Food search (USDA, Open Food Facts, barcode), custom foods, saved meals. Training and body tracking come in later milestones.
- Expo (React Native) + Expo Router; logic and maths live in `@kiln/core`, never in the UI. Weights stored in kg, energy in kcal.
- The repo is public: no personal data in screenshots or copy.

## Brand Commitments
- Name: Kiln.
- Palette is binding: neutrals only (near-black, near-white, greys) plus one accent the owner chooses, used sparingly so important controls and states stand out.
- Sleek and professional; the owner judged the previous UI as looking bad.

## Evidence on Hand
No testimonials, users, metrics or press. Do not invent any.

## Product Principles
1. Logging fast and knowing what's left matter equally: both are visible without a scroll or a tap.
2. One obvious action per place; nothing competes with "add food".
3. Numbers are the content. Hierarchy comes from type and space, not boxes.
4. Same experience on every device.

## Accessibility & Inclusion
WCAG AA contrast for all text and controls. State is never shown by colour alone.
