import { formatClock, type MealSummary } from '@kiln/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DayEntry } from '../data/log';
import { colors } from './theme';

type Props = {
  summary: MealSummary;
  onAdd: (mealId: string) => void;
  onEditEntry: (entry: DayEntry) => void;
  onSaveAsMeal?: (summary: MealSummary) => void;
};

export const mealLabel = ({ number, meal }: MealSummary) => `Meal ${number} · ${formatClock(meal.minute_of_day)}`;

export function MealSection({ summary, onAdd, onEditEntry, onSaveAsMeal }: Props) {
  const { subtotal, entries } = summary;
  const label = mealLabel(summary);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <Text style={styles.title}>{label}</Text>
          <Text style={styles.subtotal}>
            {Math.round(subtotal.kcal)} kcal · {Math.round(subtotal.protein_g)}p · {Math.round(subtotal.carbs_g)}c ·{' '}
            {Math.round(subtotal.fat_g)}f
          </Text>
        </View>

        <View style={styles.actions}>
          {onSaveAsMeal && entries.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Save ${label.toLowerCase()} as meal`}
              onPress={() => onSaveAsMeal(summary)}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryLabel}>Save meal</Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add to ${label.toLowerCase()}`}
            onPress={() => onAdd(summary.meal.id)}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          >
            <Text style={styles.addLabel}>+ Add</Text>
          </Pressable>
        </View>
      </View>

      {entries.length === 0 ? (
        <Text style={styles.emptyText}>No items logged</Text>
      ) : (
        <View style={styles.list}>
          {entries.map((entry, idx) => (
            <Pressable
              key={entry.log.id}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${entry.food.name}`}
              onPress={() => onEditEntry(entry)}
              style={({ pressed }) => [
                styles.entryRow,
                idx > 0 && styles.entryDivider,
                pressed && styles.entryPressed,
              ]}
            >
              <View style={styles.entryInfo}>
                <Text numberOfLines={1} style={styles.entryName}>
                  {entry.food.name}
                </Text>
                <Text numberOfLines={1} style={styles.entryMeta}>
                  {Math.round(entry.log.grams)} g
                  {entry.food.brand ? ` · ${entry.food.brand}` : ''}
                </Text>
              </View>
              <View style={styles.entryMacros}>
                <Text style={styles.entryKcal}>{Math.round(entry.macros.kcal)} kcal</Text>
                <Text style={styles.entryPcf}>
                  {Math.round(entry.macros.protein_g)}p · {Math.round(entry.macros.carbs_g)}c ·{' '}
                  {Math.round(entry.macros.fat_g)}f
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleGroup: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  subtotal: {
    fontSize: 12,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
  },
  secondaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  addButton: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  addLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
  emptyText: {
    fontSize: 13,
    color: colors.inkSubtle,
    paddingVertical: 4,
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  entryDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  entryPressed: {
    opacity: 0.65,
  },
  entryInfo: {
    flex: 1,
    minWidth: 0,
  },
  entryName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  entryMeta: {
    fontSize: 12,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  entryMacros: {
    alignItems: 'flex-end',
  },
  entryKcal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  entryPcf: {
    fontSize: 11,
    color: colors.inkSubtle,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  pressed: {
    opacity: 0.65,
  },
});
