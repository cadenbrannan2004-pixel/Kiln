import { buildConsistencyGrid, computeStreak, type ConsistencyGrid, type ConsistencyMode } from '@kiln/core';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from './theme';
import { ring, Tile, type PressState } from './ui';

/** Notch fill by level: empty → more. Colour is never the only signal: the headline and grid label say it in words. */
const FILL = [colors.track, colors.sandDeep, colors.sand, colors.cream] as const;
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const MODES: { value: ConsistencyMode; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];
/** Year view: notch + gap. 52 columns of 10 fit the 560 column, so the whole year shows on desktop. */
const MIN_PITCH = 10;
const GAP = 2;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const headline = (n: number) => (n > 1 ? `${n} days in a row` : plural(n, 'day'));

/** A streak headline with a Month | Year toggle over a notch grid of activity per day. */
export function ConsistencyTracker({
  label,
  counts,
  today,
  thresholds,
}: {
  /** Overline, e.g. "Meal streak". */
  label: string;
  /** Activity per local date (meals, working sets); days without any may be absent. */
  counts: Readonly<Record<string, number>>;
  today: string;
  /** Counts at which a day reaches levels 1, 2, 3 (core default 1, 2, 3). Keep the array stable. */
  thresholds?: readonly [number, number, number];
}) {
  const [mode, setMode] = useState<ConsistencyMode>('month');
  const grid = useMemo(() => buildConsistencyGrid(counts, today, mode, thresholds), [counts, today, mode, thresholds]);
  const streak = useMemo(() => computeStreak(Object.keys(counts).filter((d) => counts[d]! > 0), today), [counts, today]);
  const period = mode === 'month' ? 'this month' : 'in the last year';

  return (
    <Tile style={styles.tile}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={[type.overline, styles.muted]}>{label}</Text>
          <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
            {headline(streak.current)}
          </Text>
          <Text style={[type.small, styles.muted]}>
            Best {streak.longest} · {plural(grid.activeDays, 'day')} {period}
          </Text>
        </View>
        <View accessibilityLabel={`${label} range`} accessibilityRole="radiogroup" style={styles.toggle}>
          {MODES.map((m) => {
            const on = m.value === mode;
            return (
              <Pressable
                key={m.value}
                accessibilityRole="radio"
                aria-checked={on}
                onPress={() => setMode(m.value)}
                style={(state) => {
                  const s = state as PressState;
                  return [styles.segment, on && styles.segmentOn, !on && (s.pressed || s.hovered) && styles.segmentHover, ring(s.focused)];
                }}
              >
                <Text style={[type.small, on ? styles.onCream : styles.soft]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View accessibilityLabel={`${grid.activeDays} of ${plural(grid.days, 'day')} logged ${period}`} accessibilityRole="image" accessible>
        {mode === 'month' ? <MonthGrid grid={grid} today={today} /> : <YearGrid grid={grid} />}
      </View>

      <View style={styles.legend}>
        <Text style={[type.caption, styles.muted]}>Less</Text>
        {FILL.map((c) => (
          <View key={c} style={[styles.swatch, { backgroundColor: c }]} />
        ))}
        <Text style={[type.caption, styles.muted]}>More</Text>
      </View>
    </Tile>
  );
}

/** Days outside the range (another month, after today) are an outline, not a fill. */
const fill = (c: ConsistencyGrid['weeks'][number][number]) => (c.inRange ? { backgroundColor: FILL[c.level] } : styles.outside);

function MonthGrid({ grid, today }: { grid: ConsistencyGrid; today: string }) {
  return (
    <View style={styles.month}>
      <Text style={[type.caption, styles.muted]}>{grid.months[0]?.label}</Text>
      <View style={styles.week}>
        {WEEKDAYS.map((d, i) => (
          <Text key={i} style={[type.caption, styles.muted, styles.weekday]}>
            {d}
          </Text>
        ))}
      </View>
      {grid.weeks.map((w) => (
        <View key={w[0]!.date} style={styles.week}>
          {w.map((c) => (
            <View key={c.date} style={[styles.dayNotch, fill(c), c.date === today && styles.today]} />
          ))}
        </View>
      ))}
    </View>
  );
}

function YearGrid({ grid }: { grid: ConsistencyGrid }) {
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const pitch = Math.max(MIN_PITCH, Math.floor((width + GAP) / grid.weeks.length));
  const notch = { width: pitch - GAP, height: pitch - GAP };
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        // Opens on the most recent weeks; on a phone the rest of the year scrolls in from the left.
        <ScrollView
          ref={scroller}
          horizontal
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
          showsHorizontalScrollIndicator={false}
        >
          <View style={styles.year}>
            <View style={[styles.monthLabels, { width: pitch * grid.weeks.length - GAP }]}>
              {grid.months.map((m) => (
                <Text
                  key={m.week}
                  numberOfLines={1}
                  // A label in the last two columns would run past the grid's right edge: pin it there instead.
                  style={[type.caption, styles.muted, styles.monthLabel, m.week >= grid.weeks.length - 2 ? { right: 0 } : { left: m.week * pitch }]}
                >
                  {m.label}
                </Text>
              ))}
            </View>
            <View style={styles.columns}>
              {grid.weeks.map((w) => (
                <View key={w[0]!.date} style={styles.column}>
                  {w.map((c) => (
                    <View key={c.date} style={[styles.yearNotch, notch, fill(c)]} />
                  ))}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  toggle: { flexDirection: 'row', backgroundColor: colors.raised, borderRadius: radius.pill },
  segment: { minHeight: 44, paddingHorizontal: space.md + 2, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.cream },
  segmentHover: { backgroundColor: colors.track },
  month: { gap: space.sm - 2 },
  week: { flexDirection: 'row', gap: space.sm - 2 },
  weekday: { flex: 1, textAlign: 'center' },
  dayNotch: { flex: 1, height: 28, borderRadius: radius.sm },
  today: { outlineColor: colors.inkMuted, outlineStyle: 'solid', outlineWidth: 1.5, outlineOffset: 2 },
  outside: { borderWidth: 1, borderColor: colors.line },
  year: { gap: space.xs },
  monthLabels: { height: 16 },
  monthLabel: { position: 'absolute', top: 0 },
  columns: { flexDirection: 'row', gap: GAP },
  column: { gap: GAP },
  yearNotch: { borderRadius: radius.xs },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: radius.xs },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream, fontWeight: '600' },
});
