import type { Macros, Targets } from '@kiln/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDayHeading, formatRemaining } from './dates';
import { colors } from './theme';

type Props = {
  date: string;
  today: string;
  total: Macros;
  targets: Targets | undefined;
  remaining: Macros | undefined;
  onPrevDay: () => void;
  onNextDay: () => void;
  onToday: () => void;
  onOpenTargets: () => void;
};

type MacroCardProps = {
  label: string;
  accent: string;
  eaten: number;
  target: number | undefined;
  rem: number | undefined;
};

function barRatio(eaten: number, target: number | undefined): `${number}%` {
  if (!target || target <= 0) return '0%';
  const pct = Math.min(100, Math.max(0, Math.round((eaten / target) * 100)));
  return `${pct}%`;
}

function MacroTile({ label, accent, eaten, target, rem }: MacroCardProps) {
  const remInfo = rem !== undefined ? formatRemaining(rem, 'g') : null;
  const fill = remInfo?.over ? colors.danger : accent;
  return (
    <View style={styles.macroTile}>
      <View style={styles.macroLabelRow}>
        <View style={[styles.macroDot, { backgroundColor: accent }]} />
        <Text style={styles.macroLabel}>{label}</Text>
      </View>
      <Text style={styles.macroValue}>
        {Math.round(eaten)}
        {target !== undefined ? <Text style={styles.macroTarget}> / {Math.round(target)}g</Text> : <Text style={styles.macroTarget}>g</Text>}
      </Text>
      {target !== undefined ? (
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: barRatio(eaten, target), backgroundColor: fill }]} />
        </View>
      ) : null}
      {remInfo ? (
        <Text style={[styles.macroRem, remInfo.over && styles.overText]}>{remInfo.text}</Text>
      ) : null}
    </View>
  );
}

export function DaySummaryHeader({
  date,
  today,
  total,
  targets,
  remaining,
  onPrevDay,
  onNextDay,
  onToday,
  onOpenTargets,
}: Props) {
  const { title, subtitle } = formatDayHeading(date, today);
  const isToday = date === today;
  const kcalRem = remaining ? formatRemaining(remaining.kcal, ' kcal') : null;

  return (
    <View style={styles.card}>
      <View style={styles.dateRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          onPress={onPrevDay}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
        >
          <Text style={styles.navArrow}>‹</Text>
        </Pressable>

        <View style={styles.dateCenter}>
          <Text style={styles.dateTitle}>{title}</Text>
          <Text style={styles.dateSubtitle}>{subtitle}</Text>
        </View>

        <View style={styles.dateRight}>
          {!isToday ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Jump to today"
              onPress={onToday}
              style={({ pressed }) => [styles.todayPill, pressed && styles.pressed]}
            >
              <Text style={styles.todayPillText}>Today</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            onPress={onNextDay}
            style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
          >
            <Text style={styles.navArrow}>›</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.kcalBlock}>
        <View style={styles.kcalHeader}>
          <View>
            <Text style={styles.sectionLabel}>Calories</Text>
            <Text style={styles.kcalValue}>
              {Math.round(total.kcal)}
              {targets ? (
                <Text style={styles.kcalTarget}> / {Math.round(targets.kcal)} kcal</Text>
              ) : (
                <Text style={styles.kcalTarget}> kcal</Text>
              )}
            </Text>
          </View>
          {kcalRem ? (
            <View style={[styles.remBadge, kcalRem.over && styles.remBadgeOver]}>
              <Text style={[styles.remBadgeText, kcalRem.over && styles.overText]}>{kcalRem.text}</Text>
            </View>
          ) : null}
        </View>

        {targets ? (
          <View style={styles.kcalBarTrack}>
            <View
              style={[
                styles.kcalBarFill,
                {
                  width: barRatio(total.kcal, targets.kcal),
                  backgroundColor: kcalRem?.over ? colors.danger : colors.accent,
                },
              ]}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.macroGrid}>
        <MacroTile
          label="Protein"
          accent={colors.protein}
          eaten={total.protein_g}
          target={targets?.protein_g}
          rem={remaining?.protein_g}
        />
        <MacroTile
          label="Carbs"
          accent={colors.carbs}
          eaten={total.carbs_g}
          target={targets?.carbs_g}
          rem={remaining?.carbs_g}
        />
        <MacroTile
          label="Fat"
          accent={colors.fat}
          eaten={total.fat_g}
          target={targets?.fat_g}
          rem={remaining?.fat_g}
        />
      </View>

      {!targets ? (
        <View style={styles.noTargetsBanner}>
          <View style={styles.noTargetsTextGroup}>
            <Text style={styles.noTargetsTitle}>No daily targets set</Text>
            <Text style={styles.noTargetsSubtitle}>Add kcal and macro targets to track remaining intake.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenTargets}
            style={({ pressed }) => [styles.setTargetsButton, pressed && styles.pressed]}
          >
            <Text style={styles.setTargetsLabel}>Set targets</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 14,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrow: {
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '600',
    color: colors.ink,
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
  },
  dateTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
  },
  dateSubtitle: {
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 1,
  },
  dateRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  todayPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  kcalBlock: {
    gap: 10,
  },
  kcalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.inkSubtle,
  },
  kcalValue: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  kcalTarget: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.inkMuted,
  },
  remBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  remBadgeOver: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  remBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  kcalBarTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  kcalBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  macroGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  macroTile: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 5,
  },
  macroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  macroDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  macroLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  macroValue: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  macroTarget: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.inkSubtle,
  },
  barTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  macroRem: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  overText: {
    color: colors.danger,
  },
  noTargetsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: colors.accentSoft,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: 12,
  },
  noTargetsTextGroup: {
    flex: 1,
    minWidth: 180,
  },
  noTargetsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  noTargetsSubtitle: {
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 2,
  },
  setTargetsButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  setTargetsLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.65,
  },
});
