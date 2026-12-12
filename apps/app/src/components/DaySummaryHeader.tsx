import type { Macros, Targets } from '@kiln/core';
import { StyleSheet, Text, View } from 'react-native';

import { formatInt as fmt, formatRemaining } from './dates';
import { colors, space, tabular, type } from './theme';
import { Button, Ring, Tile } from './ui';

type Props = {
  total: Macros;
  targets: Targets | undefined;
  remaining: Macros | undefined;
  onOpenTargets: () => void;
  /** Drops "today" from the labels on any other day. */
  isToday: boolean;
};

const ratio = (eaten: number, target: number | undefined) => (target && target > 0 ? eaten / target : 0);

/** The cream calorie card (ring left, numbers right) and the three macro tiles under it. */
export function DaySummaryHeader({ total, targets, remaining, onOpenTargets, isToday }: Props) {
  return (
    <View style={styles.root}>
      <CalorieCard isToday={isToday} onOpenTargets={onOpenTargets} remaining={remaining} targets={targets} total={total} />
      <View style={styles.macros}>
        <MacroTile eaten={total.protein_g} label="Protein" rem={remaining?.protein_g} target={targets?.protein_g} />
        <MacroTile eaten={total.carbs_g} label="Carbs" rem={remaining?.carbs_g} target={targets?.carbs_g} />
        <MacroTile eaten={total.fat_g} label="Fat" rem={remaining?.fat_g} target={targets?.fat_g} />
      </View>
    </View>
  );
}

function CalorieCard({ total, targets, remaining, onOpenTargets, isToday }: Props) {
  const day = isToday ? ' today' : '';
  if (!targets || !remaining) {
    return (
      <Tile cream style={styles.cal}>
        <Ring color={colors.onCream} ratio={0} size={120} stroke={12} track={colors.creamTrack} />
        <View style={styles.nums}>
          <Text numberOfLines={1} style={[type.display, styles.onCream]}>
            {fmt(total.kcal)}
          </Text>
          <Text style={[type.small, styles.onCreamMuted]}>kcal eaten{day}</Text>
          <Text style={[type.caption, styles.onCreamMuted, styles.hint]}>Set daily targets to see what you have left.</Text>
          <Button label="Set targets" onPress={onOpenTargets} style={styles.setTargets} variant="dark" />
        </View>
      </Tile>
    );
  }

  const left = Math.round(remaining.kcal);
  const over = left < 0;
  const r = ratio(total.kcal, targets.kcal);
  return (
    <Tile cream style={styles.cal}>
      <Ring color={over ? colors.accentOnCream : colors.onCream} ratio={r} size={120} stroke={12} track={colors.creamTrack}>
        <Text style={[type.heading, tabular, styles.onCream]}>{Math.round(r * 100)}%</Text>
        <Text style={[type.caption, styles.onCreamMuted]}>of target</Text>
      </Ring>
      <View style={styles.nums}>
        <Text
          accessibilityLabel={`${fmt(Math.abs(left))} kcal ${over ? 'over target' : `left${day}`}`}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[type.display, over ? styles.overOnCream : styles.onCream]}
        >
          {fmt(Math.abs(left))}
        </Text>
        <Text style={[type.small, over ? styles.overOnCream : styles.onCreamMuted]}>
          {over ? 'kcal over target' : `kcal left${day}`}
        </Text>
        <View style={styles.split}>
          <View>
            <Text style={[type.stat, styles.onCream]}>{fmt(total.kcal)}</Text>
            <Text style={[type.caption, styles.onCreamMuted]}>Eaten</Text>
          </View>
          <View style={styles.right}>
            <Text style={[type.stat, styles.onCream]}>{fmt(targets.kcal)}</Text>
            <Text style={[type.caption, styles.onCreamMuted]}>Target</Text>
          </View>
        </View>
      </View>
    </Tile>
  );
}

function MacroTile({ label, eaten, target, rem }: { label: string; eaten: number; target?: number; rem?: number }) {
  const remInfo = rem !== undefined ? formatRemaining(rem, ' g') : null;
  return (
    <Tile style={styles.macro}>
      <Ring
        color={remInfo?.over ? colors.accent : colors.sand}
        ratio={ratio(eaten, target)}
        size={38}
        stroke={3.5}
        track={colors.sandDeep}
      />
      <View>
        <Text numberOfLines={1} style={[type.stat, styles.ink]}>
          {fmt(eaten)}
          <Text style={[type.caption, styles.muted]}>{target !== undefined ? ` / ${fmt(target)}` : ' g'}</Text>
        </Text>
        <Text style={[type.caption, styles.muted]}>{label}</Text>
        {remInfo ? <Text style={[type.caption, tabular, remInfo.over ? styles.over : styles.muted]}>{remInfo.text}</Text> : null}
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md - 2 },
  cal: { flexDirection: 'row', alignItems: 'center', gap: space.lg + 2, padding: space.lg + 2 },
  nums: { flex: 1, minWidth: 0 },
  split: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: space.md + 2,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.creamTrack,
  },
  right: { alignItems: 'flex-end' },
  hint: { marginTop: space.sm },
  setTargets: { alignSelf: 'flex-start', marginTop: space.md },
  macros: { flexDirection: 'row', gap: space.md - 2 },
  macro: { flex: 1, minWidth: 0, padding: space.md, paddingTop: space.md + 2, gap: space.md },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
  overOnCream: { color: colors.accentOnCream },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  over: { color: colors.accent, fontWeight: '600' },
});
