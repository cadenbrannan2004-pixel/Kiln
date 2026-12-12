import type { MealSummary } from '@kiln/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DayEntry } from '../data/log';
import { formatClock12, formatInt } from './dates';
import { colors, radius, space, tabular, type } from './theme';
import { Button, ring, Icon, type PressState, Tile } from './ui';

const r = Math.round;

export const mealLabel = ({ number, meal }: MealSummary) => `Meal ${number} · ${formatClock12(meal.minute_of_day)}`;

const macroLine = ({ subtotal, entries }: MealSummary, withCount: boolean) =>
  `${withCount ? `${entries.length} ${entries.length === 1 ? 'food' : 'foods'} · ` : ''}${r(subtotal.protein_g)} P · ${r(subtotal.carbs_g)} C · ${r(subtotal.fat_g)} F`;

type Props = {
  summary: MealSummary;
  expanded: boolean;
  onToggle: (mealId: string) => void;
  onAdd: (mealId: string) => void;
  onEditTime: (summary: MealSummary) => void;
  onEditEntry: (entry: DayEntry) => void;
  onSaveAsMeal: (summary: MealSummary) => void;
};

/** One timed meal. Collapsed it is a single line; open it lists foods and its actions. */
export function MealSection({ summary, expanded, onToggle, onAdd, onEditTime, onEditEntry, onSaveAsMeal }: Props) {
  const { meal, number, entries, subtotal } = summary;
  const name = `Meal ${number}`;
  const time = formatClock12(meal.minute_of_day);
  return (
    <Tile style={styles.card}>
      <Pressable
        accessibilityHint="Change when you ate it"
        accessibilityLabel={`${name} time, ${time}`}
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => onEditTime(summary)}
        style={(state) => {
          const s = state as PressState;
          return [styles.time, (s.pressed || s.hovered) && styles.timePressed, ring(s.focused)];
        }}
      >
        <Text style={[type.caption, tabular, styles.sand]}>{time}</Text>
      </Pressable>
      <Pressable
        accessibilityLabel={`${name}, ${formatInt(subtotal.kcal)} kcal`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => onToggle(meal.id)}
        style={(state) => [styles.head, ring((state as PressState).focused)]}
      >
        <View style={styles.flex}>
          <Text aria-level={3} role="heading" style={[type.bodyStrong, styles.title]}>
            {name}
          </Text>
          <Text numberOfLines={1} style={[type.caption, tabular, styles.muted]}>
            {macroLine(summary, !expanded)}
          </Text>
        </View>
        <Text style={[type.stat, styles.ink]}>
          {formatInt(subtotal.kcal)}
          <Text style={[type.caption, styles.muted]}> kcal</Text>
        </Text>
      </Pressable>

      {expanded ? (
        <>
          <View style={styles.list}>
            {entries.map((entry) => (
              <Pressable
                key={entry.log.id}
                accessibilityHint="Change grams or meal, or delete"
                accessibilityLabel={`${entry.food.name}, ${r(entry.log.grams)} grams, ${r(entry.macros.kcal)} kcal`}
                accessibilityRole="button"
                onPress={() => onEditEntry(entry)}
                style={(state) => {
                  const s = state as PressState;
                  return [styles.row, (s.pressed || s.hovered) && styles.rowPressed, ring(s.focused)];
                }}
              >
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[type.body, styles.ink]}>
                    {entry.food.name}
                  </Text>
                  <Text numberOfLines={1} style={[type.caption, tabular, styles.muted]}>
                    {formatInt(entry.log.grams)} g{entry.food.brand ? ` · ${entry.food.brand}` : ''}
                  </Text>
                </View>
                <Text style={[type.body, tabular, styles.soft]}>{formatInt(entry.macros.kcal)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.actions}>
            <Button accessibilityLabel={`Add food to ${name}`} icon="plus" label="Add food" onPress={() => onAdd(meal.id)} variant="sand" />
            <Button accessibilityLabel={`Save ${name} as a template`} label="Save meal" onPress={() => onSaveAsMeal(summary)} />
          </View>
        </>
      ) : null}
    </Tile>
  );
}

/** The cream card that leads the list: start the next meal now, or at a time you pick. */
export function NextMealCard({
  number,
  minute,
  onPickTime,
  onStart,
}: {
  number: number;
  minute: number;
  onPickTime: () => void;
  onStart: () => void;
}) {
  const time = formatClock12(minute);
  return (
    <Tile cream style={styles.next}>
      <Text style={[type.overline, styles.onCreamMuted]}>Next meal</Text>
      <Text style={[type.bodyStrong, styles.titleOnCream]}>Meal {number}</Text>
      <Text style={[type.caption, styles.onCreamMuted]}>Starts at the time below. Tap it to change it.</Text>
      <View style={styles.nextActions}>
        <Pressable
          accessibilityLabel={`Meal time, ${time}. Change`}
          accessibilityRole="button"
          onPress={onPickTime}
          style={(state) => {
            const s = state as PressState;
            return [styles.chip, (s.pressed || s.hovered) && styles.chipPressed, ring(s.focused)];
          }}
        >
          <Icon color={colors.onCream} name="clock" size={16} />
          <Text style={[type.bodyStrong, tabular, styles.onCream]}>{time}</Text>
        </Pressable>
        <Button icon="plus" label="Start meal" onPress={onStart} style={styles.flex} variant="dark" />
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space.lg, paddingTop: space.lg - 2, paddingBottom: space.md },
  time: { alignSelf: 'flex-start', borderRadius: radius.sm, paddingVertical: 2, paddingHorizontal: 4, marginLeft: -4 },
  timePressed: { backgroundColor: colors.raised },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.xs, borderRadius: radius.sm },
  title: { fontSize: 17, color: colors.ink },
  flex: { flex: 1, minWidth: 0 },
  list: { marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 54,
    paddingHorizontal: space.sm,
    marginHorizontal: -space.sm,
    borderRadius: radius.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowPressed: { backgroundColor: colors.raised },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md },
  next: { padding: space.lg + 2, paddingTop: space.lg, gap: 2 },
  titleOnCream: { fontSize: 17, color: colors.onCream, marginTop: space.xs },
  nextActions: { flexDirection: 'row', gap: space.sm, marginTop: space.md + 2 },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.creamEdge,
  },
  chipPressed: { backgroundColor: colors.creamTrack },
  sand: { color: colors.sand, fontWeight: '600' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
