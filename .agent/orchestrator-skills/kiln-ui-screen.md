# Skill · Kiln UI screen (Expo / React Native)

- Colours, spacing, radius and type only from `apps/app/src/components/theme.ts`; no raw hex or rgba anywhere else (`DESIGN.md` Theme Rule).
- Build from `apps/app/src/components/ui.tsx` (Tile, Button, IconButton, Ring, Icon, Field, Sheet); extend it rather than restyling per screen.
- No math in the UI: import from `@kiln/core`; data comes from `apps/app/src/data/**`. Store kg and kcal, convert only for display.
- One cream tile per screen; the accent only for the primary action, over target, errors and focus. Colour never carries meaning alone.
- Text contrast AA or better (4.5:1 body, 3:1 large); every touch target at least 44px; icon-only controls have an accessibility label.
- Every pressable takes `ring(s.focused)`; check it with the keyboard on web.
- Screenshots at 360px and 1280px (`pnpm web`), attached to the PR; none show personal data.
- Touch only the card's *Files to touch*; ask the architect before a data or core change.
