import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MealTemplateView } from '../data/meals';
import { formatInt } from './dates';
import { colors, radius, space, tabular, type } from './theme';
import { ring, type PressState } from './ui';

/** "3 foods · 42 P · 55 C · 12 F" under a template's name, its kcal on the right. */
export function MealTemplateRow({ view, hint, last, onPress }: { view: MealTemplateView; hint: string; last?: boolean; onPress: () => void }) {
  const { template, items, macros } = view;
  const count = `${items.length} ${items.length === 1 ? 'food' : 'foods'}`;
  const detail = `${count} · ${formatInt(macros.protein_g)} P · ${formatInt(macros.carbs_g)} C · ${formatInt(macros.fat_g)} F`;
  const spoken = `${count}, ${formatInt(macros.protein_g)} grams protein, ${formatInt(macros.carbs_g)} grams carbs, ${formatInt(macros.fat_g)} grams fat`;
  const kcal = `${formatInt(macros.kcal)} kcal`;
  return (
    <Pressable
      accessibilityHint={hint}
      accessibilityLabel={`${template.name}, ${kcal}, ${spoken}`}
      accessibilityRole="button"
      onPress={onPress}
      style={(state) => {
        const s = state as PressState;
        return [styles.row, last && styles.last, (s.pressed || s.hovered) && styles.rowPressed, ring(s.focused)];
      }}
    >
      <View style={styles.flex}>
        <Text numberOfLines={2} style={[type.body, styles.ink]}>
          {template.name}
        </Text>
        <Text style={[type.caption, tabular, styles.muted]}>{detail}</Text>
      </View>
      <Text style={[type.small, tabular, styles.soft]}>{kcal}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 58,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    marginHorizontal: -space.sm,
    borderRadius: radius.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  last: { borderBottomWidth: 0 },
  rowPressed: { backgroundColor: colors.raised },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
});
