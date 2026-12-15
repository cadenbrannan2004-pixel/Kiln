import type { TextStyle } from 'react-native';

/**
 * Kiln tokens. The only place raw colours live.
 * Near-black board with dark tiles, cream for the one thing that leads each screen,
 * sand for quiet emphasis. No hue beyond these: the accent reuses cream on dark and espresso on cream.
 * Contrast: ink on tile 15.7:1 · inkMuted on tile 5.2:1 · sand on tile 8.8:1 ·
 * onCream 14.4:1 · onCreamMuted 5.3:1 · accent on board 16.2:1 (tile 14.4:1) · accentOnCream 5.3:1.
 */
export const colors = {
  board: '#0A0A0B', // screen background
  tile: '#19191B', // cards and tiles
  raised: '#222224', // round buttons, pills and sheets on the board
  track: '#2E2E31', // ring tracks, pressed rows
  line: 'rgba(255, 255, 255, 0.07)', // tile edges and row dividers
  inkFaint: '#5A5853', // decorative and disabled only (exempt from contrast rules)
  inkMuted: '#8E8C88', // secondary text
  inkSoft: '#CFCCC6', // numbers in lists, quiet controls
  ink: '#F4F2EE', // primary text

  cream: '#ECE8DF', // the leading card, selected day and tab
  onCream: '#1A1917', // text and dark pills on cream
  onCreamMuted: '#625E57', // secondary text on cream
  creamTrack: 'rgba(26, 25, 23, 0.12)', // ring track and hairlines on cream
  creamEdge: 'rgba(26, 25, 23, 0.25)', // outlined pills on cream

  sand: '#C9B596', // macro rings, meal times
  sandDeep: '#3A342B', // sand pill fill (cream text on it is 10:1)

  accent: '#ECE8DF', // = cream: the add button, over-target, errors, focus rings
  onAccent: '#1A1917', // = onCream: text and icons on an accent fill
  accentOnCream: '#625E57', // = onCreamMuted: the accent where it sits on cream (over target)

  scrim: 'rgba(0, 0, 0, 0.6)',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { xs: 3, sm: 10, md: 16, tile: 26, pill: 999 } as const;

/** One family (the platform sans); rank comes from size and weight. */
const numeric: TextStyle = { fontVariant: ['tabular-nums'] };
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8 },
  display: { fontSize: 44, lineHeight: 48, fontWeight: '700', letterSpacing: -1.5, ...numeric },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3 },
  stat: { fontSize: 18, lineHeight: 24, fontWeight: '600', ...numeric },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '600', letterSpacing: 0.9, textTransform: 'uppercase' },
} as const satisfies Record<string, TextStyle>;

export const tabular = numeric;

export const layout = { maxWidth: 560, gutter: 18, tabBarSpace: 120 } as const;
