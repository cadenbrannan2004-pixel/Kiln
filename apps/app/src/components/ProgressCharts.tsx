import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { formatInt, MONTHS, parseLocalDate } from './dates';
import { titleCase } from './ExercisePicker';
import { colors, radius, space, tabular, type } from './theme';
import { ring, type PressState } from './ui';

// Chart geometry only: every value drawn here was computed by @kiln/core.

/** "Dec 14" from a local YYYY-MM-DD date. */
export function shortDate(date: string): string {
  const d = parseLocalDate(date);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

/** Measures the width it's given, then draws the chart (svg needs pixel sizes). */
function Sized({ height, label, children }: { height: number; label: string; children: (width: number) => ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="image"
      accessible
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      style={{ height }}
    >
      {width > 0 ? children(width) : null}
    </View>
  );
}

/** A round step (1, 2, 2.5 or 5 × 10ⁿ) at least `raw`. */
function niceStep(raw: number): number {
  const m = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].find((f) => f * m >= raw)! * m;
}

/** Gridlines on round values covering the data: about three steps, from zero for bars. */
function yScale(values: number[], fromZero = false) {
  const min = fromZero ? 0 : Math.min(...values);
  const max = Math.max(...values);
  const step = niceStep(max > min ? (max - min) / 3 : Math.max(1, Math.abs(max) * 0.02));
  const lo = fromZero ? 0 : Math.floor(min / step) * step;
  const hi = Math.max(lo + step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(t);
  return { lo, hi, ticks };
}

/** Axis text in the platform sans (svg text otherwise falls back to a serif on web). */
const AXIS_FONT = Platform.select({ web: 'system-ui, -apple-system, Roboto, sans-serif', default: undefined });

export type ChartInk = { grid: string; label: string; line: string; dot: string; mark: string; ring: string };
export const ON_CREAM: ChartInk = { grid: colors.creamTrack, label: colors.onCreamMuted, line: colors.onCream, dot: colors.onCreamMuted, mark: colors.onCream, ring: colors.cream };
export const ON_TILE: ChartInk = { grid: colors.line, label: colors.inkMuted, line: colors.sand, dot: colors.sand, mark: colors.cream, ring: colors.tile };

const AXIS_W = 44;
const PAD_TOP = 8;
const PAD_BOTTOM = 22;

/**
 * A date-x line chart: `dots` as small markers, `line` as a 2px line, `marked` dots drawn larger (PRs).
 * The first and last dates label the x axis; three gridlines label y.
 */
export function TrendChart({
  dots = [],
  line = [],
  marked = [],
  ink,
  height = 168,
  format,
  label,
}: {
  dots?: { date: string; value: number }[];
  line?: { date: string; value: number }[];
  marked?: boolean[];
  ink: ChartInk;
  height?: number;
  format: (v: number) => string;
  label: string;
}) {
  const all = [...dots, ...line];
  const dates = all.map((p) => dayNumber(p.date));
  const x0 = Math.min(...dates);
  const x1 = Math.max(...dates);
  const { lo, hi, ticks } = yScale(all.map((p) => p.value));
  const first = all.reduce((a, b) => (a.date < b.date ? a : b)).date;
  const last = all.reduce((a, b) => (a.date > b.date ? a : b)).date;
  return (
    <Sized height={height} label={label}>
      {(width) => {
        const plotW = width - AXIS_W - 8;
        const plotH = height - PAD_TOP - PAD_BOTTOM;
        const x = (date: string) => AXIS_W + (x1 === x0 ? plotW / 2 : ((dayNumber(date) - x0) / (x1 - x0)) * plotW);
        const y = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * plotH;
        const d = line.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
        return (
          <Svg height={height} width={width}>
            {ticks.map((t) => (
              <Line key={t} stroke={ink.grid} strokeWidth={1} x1={AXIS_W} x2={width} y1={y(t)} y2={y(t)} />
            ))}
            {ticks.map((t) => (
              <SvgText key={`l${t}`} fill={ink.label} fontFamily={AXIS_FONT} fontSize={11} textAnchor="end" x={AXIS_W - 8} y={y(t) + 4}>
                {format(t)}
              </SvgText>
            ))}
            <SvgText fill={ink.label} fontFamily={AXIS_FONT} fontSize={11} x={AXIS_W} y={height - 4}>
              {shortDate(first)}
            </SvgText>
            {last !== first ? (
              <SvgText fill={ink.label} fontFamily={AXIS_FONT} fontSize={11} textAnchor="end" x={width - 2} y={height - 4}>
                {shortDate(last)}
              </SvgText>
            ) : null}
            {line.length > 1 ? <Path d={d} fill="none" stroke={ink.line} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} /> : null}
            {line.length === 1 ? <Circle cx={x(line[0]!.date)} cy={y(line[0]!.value)} fill={ink.line} r={4} /> : null}
            {dots.map((p, i) =>
              marked[i] ? (
                <Circle key={i} cx={x(p.date)} cy={y(p.value)} fill={ink.mark} r={6} stroke={ink.ring} strokeWidth={2} />
              ) : (
                <Circle key={i} cx={x(p.date)} cy={y(p.value)} fill={ink.dot} r={4} stroke={ink.ring} strokeWidth={2} />
              ),
            )}
          </Svg>
        );
      }}
    </Sized>
  );
}

/**
 * Weekly bars (sand; this week cream) with a dashed tick at each week's target. A week with
 * no entries has no bar. The first week and "This week" label the x axis.
 */
export function WeekBars({
  weeks,
  height = 150,
  label,
}: {
  weeks: { weekStart: string; value: number | null; target: number | null }[];
  height?: number;
  label: string;
}) {
  const values = weeks.flatMap((w) => [w.value ?? 0, w.target ?? 0]);
  const { hi, ticks } = yScale(values, true);
  return (
    <Sized height={height} label={label}>
      {(width) => {
        const plotW = width - AXIS_W;
        const plotH = height - PAD_TOP - PAD_BOTTOM;
        const slot = plotW / weeks.length;
        const barW = Math.max(6, slot - 8);
        const y = (v: number) => PAD_TOP + (1 - v / hi) * plotH;
        return (
          <Svg height={height} width={width}>
            {ticks.map((t) => (
              <Line key={t} stroke={colors.line} strokeWidth={1} x1={AXIS_W} x2={width} y1={y(t)} y2={y(t)} />
            ))}
            {ticks.map((t) => (
              <SvgText key={`l${t}`} fill={colors.inkMuted} fontFamily={AXIS_FONT} fontSize={11} textAnchor="end" x={AXIS_W - 8} y={y(t) + 4}>
                {formatInt(t)}
              </SvgText>
            ))}
            {weeks.map((w, i) => {
              const left = AXIS_W + i * slot + (slot - barW) / 2;
              const current = i === weeks.length - 1;
              return (
                <G key={w.weekStart}>
                  {w.value ? (
                    <Path
                      d={roundedTop(left, y(w.value), barW, y(0) - y(w.value), Math.min(4, barW / 2))}
                      fill={current ? colors.cream : colors.sand}
                    />
                  ) : null}
                  {w.target ? (
                    <Line stroke={colors.ink} strokeDasharray="3 3" strokeWidth={2} x1={left - 3} x2={left + barW + 3} y1={y(w.target)} y2={y(w.target)} />
                  ) : null}
                </G>
              );
            })}
            <SvgText fill={colors.inkMuted} fontFamily={AXIS_FONT} fontSize={11} x={AXIS_W} y={height - 4}>
              {shortDate(weeks[0]!.weekStart)}
            </SvgText>
            <SvgText fill={colors.inkMuted} fontFamily={AXIS_FONT} fontSize={11} textAnchor="end" x={width - 2} y={height - 4}>
              This week
            </SvgText>
          </Svg>
        );
      }}
    </Sized>
  );
}

/** A bar rounded at its data end (the top) and square on the baseline. */
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * One row per muscle: this week's working sets as a sand bar and the recent weekly average as an
 * ink tick, with both numbers in words beside it.
 */
export function VolumeBars({ rows }: { rows: { muscle: string; sets: number; average: number }[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.sets, r.average]));
  return (
    <View style={styles.volume}>
      {rows.map((r) => (
        <View
          key={r.muscle}
          accessibilityLabel={`${titleCase(r.muscle)}: ${r.sets} ${r.sets === 1 ? 'set' : 'sets'} this week, ${fmt1(r.average)} a week on average`}
          accessible
          style={styles.volumeRow}
        >
          <View style={styles.volumeHead}>
            <Text numberOfLines={1} style={[type.small, styles.ink, styles.flex]}>
              {titleCase(r.muscle)}
            </Text>
            <Text style={[type.small, tabular, styles.soft]}>
              {r.sets} <Text style={styles.muted}>· avg {fmt1(r.average)}</Text>
            </Text>
          </View>
          <View style={styles.track}>
            {r.sets > 0 ? <View style={[styles.fill, { width: `${(r.sets / max) * 100}%` }]} /> : null}
            {r.average > 0 ? <View style={[styles.tick, { left: `${(r.average / max) * 100}%` }]} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const fmt1 = (n: number) => String(Math.round(n * 10) / 10);

/** A radio pill of short options (range, lift). On cream the selected segment is espresso. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  onCream,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  onCream?: boolean;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={[styles.toggle, onCream && styles.toggleOnCream]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            aria-checked={on}
            onPress={() => onChange(o.value)}
            style={(state) => {
              const s = state as PressState;
              return [
                styles.segment,
                on && (onCream ? styles.segmentOnDark : styles.segmentOn),
                !on && (s.pressed || s.hovered) && (onCream ? styles.segmentHoverCream : styles.segmentHover),
                ring(s.focused),
              ];
            }}
          >
            <Text style={[type.small, on ? (onCream ? styles.creamText : styles.onCreamText) : onCream ? styles.onCreamMuted : styles.soft]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Legend swatch: a dot, a short line, or the larger ringed PR dot, so each series differs by shape
 * (as drawn in the chart), not only by tone.
 */
export function LegendMark({ kind, color }: { kind: 'dot' | 'line' | 'pr'; color: string }) {
  if (kind === 'pr') {
    return (
      <Svg height={14} width={18}>
        <Circle cx={9} cy={7} fill={color} r={6} stroke={colors.tile} strokeWidth={2} />
      </Svg>
    );
  }
  return (
    <Svg height={10} width={18}>
      {kind === 'dot' ? <Circle cx={9} cy={5} fill={color} r={4} /> : <Rect fill={color} height={2.5} rx={1.25} width={18} x={0} y={3.75} />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  volume: { gap: space.md },
  volumeRow: { gap: space.xs + 2 },
  volumeHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: colors.track },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill, backgroundColor: colors.sand },
  tick: { position: 'absolute', top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: colors.ink },
  toggle: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: radius.pill },
  toggleOnCream: { backgroundColor: colors.creamTrack },
  segment: { minHeight: 44, minWidth: 52, paddingHorizontal: space.md + 2, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.cream },
  segmentOnDark: { backgroundColor: colors.onCream },
  segmentHover: { backgroundColor: colors.track },
  segmentHoverCream: { backgroundColor: colors.creamEdge },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCreamText: { color: colors.onCream, fontWeight: '600' },
  creamText: { color: colors.cream, fontWeight: '600' },
  onCreamMuted: { color: colors.onCreamMuted },
});
