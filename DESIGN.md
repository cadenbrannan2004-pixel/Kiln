---
name: Kiln
description: Dark tiles on a near-black board, one cream card that leads each screen, sand for quiet emphasis; the accent reuses cream, no other hue.
colors:
  board: "#0A0A0B"
  tile: "#19191B"
  raised: "#222224"
  track: "#2E2E31"
  line: "rgba(255, 255, 255, 0.07)"
  ink-faint: "#5A5853"
  ink-muted: "#8E8C88"
  ink-soft: "#CFCCC6"
  ink: "#F4F2EE"
  cream: "#ECE8DF"
  on-cream: "#1A1917"
  on-cream-muted: "#625E57"
  cream-track: "rgba(26, 25, 23, 0.12)"
  cream-edge: "rgba(26, 25, 23, 0.25)"
  sand: "#C9B596"
  sand-deep: "#3A342B"
  accent: "#ECE8DF"
  on-accent: "#1A1917"
  accent-on-cream: "#625E57"
  scrim: "rgba(0, 0, 0, 0.6)"
typography:
  large-title:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: "40px"
    letterSpacing: "-0.8px"
  display:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: "48px"
    letterSpacing: "-1.5px"
    fontFeature: "tnum"
  title:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: "30px"
    letterSpacing: "-0.4px"
  heading:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: "26px"
    letterSpacing: "-0.3px"
  stat:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "24px"
    fontFeature: "tnum"
  body:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "22px"
  body-strong:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "22px"
  small:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
  caption:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  overline:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "14px"
    letterSpacing: "0.9px"
rounded:
  xs: "3px"
  sm: "10px"
  md: "16px"
  tile: "26px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  tile:
    backgroundColor: "{colors.tile}"
    rounded: "{rounded.tile}"
    padding: "16px"
  tile-cream:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.on-cream}"
    rounded: "{rounded.tile}"
    padding: "18px"
  button-cream:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.on-cream}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-dark:
    backgroundColor: "{colors.on-cream}"
    textColor: "{colors.cream}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-sand:
    backgroundColor: "{colors.sand-deep}"
    textColor: "{colors.cream}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-quiet:
    textColor: "{colors.ink-muted}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "44px"
  icon-button:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.pill}"
    size: "44px"
  icon-button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    size: "44px"
  field-input:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "48px"
  sheet:
    backgroundColor: "{colors.tile}"
    rounded: "{rounded.tile}"
    padding: "24px"
    width: "480px"
  tab-bar:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.pill}"
    height: "64px"
    width: "440px"
  tab-active:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.on-cream}"
    rounded: "{rounded.pill}"
    height: "48px"
  day-pill:
    backgroundColor: "{colors.tile}"
    rounded: "{rounded.md}"
  day-pill-selected:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.on-cream}"
---

# Design System: Kiln

## Overview

**North star: the instrument panel.** Kiln is a stack of soft dark tiles on a near-black board, like a well-made gym app or a coffee machine's dial screen. Each screen has **one cream card**, the thing to look at or do first. On Today that's the calorie card. Everything else is a dark tile, ranked by type size and weight.

The palette is black and cream. Sand (a light brown) gives quiet emphasis without shouting: macro rings, meal times, the "Add food" pill. There is no other hue. The accent is cream itself (espresso on the cream card), kept for the one primary action (the round "+"), going over a target, errors and keyboard focus.

**Key characteristics**
- A near-black board; every surface on it is a rounded tile (26px radius) with a hairline edge.
- One cream card per screen. Cream also marks "you are here": the selected day, the active tab, the chosen option.
- Sand for secondary emphasis; the accent only in the roles listed below.
- One family, the platform sans, with tabular numbers on every figure.
- Progress is a solid ring: big inside the cream card, small on each macro tile.
- Pills and round buttons, never square ones; every touch target is at least 44px.

## Colors

### Neutral
- **Board** `#0A0A0B`: the screen background.
- **Tile** `#19191B`: cards, tiles and sheets, with a 1px **line** edge (`rgba(255,255,255,0.07)`).
- **Raised** `#222224`: round icon buttons, unselected pills, the tab bar.
- **Track** `#2E2E31`: pressed and hovered surfaces.
- **Ink** `#F4F2EE` primary text (15.7:1 on tile); **ink-soft** `#CFCCC6` list numbers; **ink-muted** `#8E8C88` secondary text (5.2:1 on tile); **ink-faint** `#5A5853` decorative and disabled only.

### Cream
- **Cream** `#ECE8DF`: the leading card, the selected day, the active tab, the primary button in sheets.
- **On-cream** `#1A1917` text and dark pills on cream (14.4:1); **on-cream-muted** `#625E57` secondary text on cream (5.3:1).
- **Cream-track** and **cream-edge**: ring track, hairlines and outlined pills on cream.

### Sand
- **Sand** `#C9B596`: macro rings, meal times and today's date in the week strip (8.8:1 on tile).
- **Sand-deep** `#3A342B`: the fill of the sand pill and the macro ring track.

### Accent
- **Accent** = cream `#ECE8DF` (16.2:1 on board, 14.4:1 on tile) with **on-accent** `#1A1917` on its fill. **Accent-on-cream** = on-cream-muted `#625E57` where it sits on the cream card (5.3:1). No new hue: the owner dropped the earlier blue to keep Kiln warm and neutral (card 041).

**The One Voice Rule.** The accent appears in exactly four roles: the primary action, an over-target state, an error and the keyboard focus ring. Anything else is cream, sand or grey.

**The Theme Rule.** Raw colours live only in `apps/app/src/components/theme.ts`. Screens and components use the tokens.

## Typography

One family: the platform system sans (SF on Apple, Roboto on Android, system-ui on web). Numbers use tabular figures so they don't jitter as they change.

### Hierarchy
- **Large title** 34/40, 700: the screen name ("Today").
- **Display** 44/48, 700, tabular: the one big number (kcal left).
- **Title** 24/30, 700: sheet titles.
- **Heading** 20/26, 700: section names ("Meals").
- **Stat** 18/24, 600, tabular: tile figures and meal kcal.
- **Body** 16/22 and **body-strong** 16/22, 600: rows and button labels.
- **Small** 14/20, 500 and **caption** 12/16, 500: secondary text.
- **Overline** 11/14, 600, uppercase, +0.9 tracking: tiny labels like "Next meal".

**The Sentence Case Rule.** Labels and buttons use sentence case. The overline is the only uppercase.

**The Tabular Rule.** Every number on screen uses tabular figures (`tabular` from `theme.ts`).

## Layout

- Phone first, one design on every device. On wide screens the column stops at 560px and centres.
- An 18px gutter; 10px between tiles; a larger gap before a new section.
- The tab bar floats 16px above the bottom edge (or the safe area), and the scroll content leaves 120px clear for it.
- Bento rhythm: a full-width card, then a row of equal tiles, then a list of full-width tiles.

## Elevation & Depth

Depth comes from tone, not shadows: board → tile → raised. The floating tab bar is the only element with a shadow, because it sits over moving content. Sheets dim the board with the **scrim**.

## Shapes

Tiles 26px; inputs 16px; small pressed areas and month notches 10px; year notches and legend swatches 3px; buttons, chips and the tab bar are full pills. Rings use round caps.

## Components

All shared pieces live in `apps/app/src/components/ui.tsx`. New screens reuse them instead of styling from scratch.

- **Tile / Tile cream**: the surface for everything. One cream tile per screen.
- **Button**: `cream` (leads on dark, e.g. Save in a sheet), `dark` (leads on cream, e.g. Start meal), `sand` (the action inside a dark tile, e.g. Add food), `raised`, `quiet` (bare text, e.g. Cancel), `quietOnCream`, `outlineOnCream` (e.g. the time chip), and `primary` (accent, rare).
- **IconButton**: 44px round; `raised` by default, `primary` for the screen's one add action.
- **Ring**: a solid progress ring with optional centred content.
- **Icon**: stroke icons on a 24 grid (plus, calendar, food, lift, progress, me, clock, left, right).
- **Field**: caption label over an input; the focused or invalid border turns to the accent (cream). Optional hint line.
- **Sheet**: bottom sheet on phones, a centred panel at 600px and up.
- **TabBar** (`TabBar.tsx`): the floating pill bar. The active tab is a cream pill with its label; tabs for screens that don't exist yet show dimmed and disabled.
- **ConsistencyTracker**: a dark tile with the streak headline, a Month | Year radio pill and a notch grid (level 0 track, 1 sand-deep, 2 sand, 3 cream; days out of range a hairline outline). Month is a 7-column calendar with today outlined; Year is 52 week columns that open on the latest weeks. On Today (meals) and Workouts (working sets).
- **ProgressCharts** (`ProgressCharts.tsx`): svg charts for the Progress tab. `TrendChart` (2px line, 4px dots with a 2px surface ring, PR dots larger in cream), `WeekBars` (sand bars rounded at the top, this week cream, a dashed ink tick at each week's target), `VolumeBars` (sand fill on a track with an ink tick for the average) and `Segmented` (a 44px radio pill; on cream the selected segment is espresso). Gridlines land on round values and use the hairline; every chart carries a text label and a legend that differs by shape, so colour never carries meaning alone.
- **TodayHeader**, **DaySummaryHeader** (cream calorie card + macro tiles), **MealSection** (timed meal tile + the cream Next meal card), **MealTimeModal**, **DatePickerModal**, **EntryEditModal**, **SaveMealModal**.

**The Focus Rule.** Keyboard focus draws a 2px cream ring offset by 2px over a 6px board-dark halo, so it reads dark | cream | dark and separates from any fill on any surface, the cream card included (`ring()` in `ui.tsx`), shown only when focus came from the keyboard. Every pressable takes it.

## Do's and Don'ts

### Do:
- Lead each screen with one cream tile, and put the next obvious action on it.
- Use sand for "secondary but important"; save the accent for its four roles.
- Show progress as a ring, and state the number beside it in words ("1,058 kcal left").
- Keep times in 12-hour form for display ("6:42 PM"), and accept 12- or 24-hour input.
- Give every icon-only control an accessible label.

### Don't:
- Don't add a second cream card on the same screen.
- Don't use the accent for decoration or links, and don't add a new hue.
- Don't add shadows to tiles or square corners to buttons.
- Don't introduce a new font, or raw colours outside `theme.ts`.
- Don't show a tab, button or link that does nothing without marking it disabled.
