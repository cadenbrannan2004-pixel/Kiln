import { entryMacros, type Food, foodLogSchema, type NewFood } from '@kiln/core';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatInt } from './dates';
import { colors, radius, space, tabular, type } from './theme';
import { Button, ErrorText, Field, Sheet } from './ui';

/** A saved food (has an id) or a search result not saved yet. */
export type PickedFood = Food | NewFood;

type Props = {
  food: PickedFood;
  /** "Meal 2 · 12:30 PM" or "New meal · 6:42 PM". */
  mealLabel: string;
  onClose: () => void;
  onAdd: (grams: number) => Promise<void>;
  /** Saved foods only: opens the food to fix its values. */
  onEdit?: () => void;
};

/** The amount step: grams, a live preview, and "Add" into the route's meal. */
export function AddFoodSheet({ food, mealLabel, onClose, onAdd, onEdit }: Props) {
  const [gramsText, setGramsText] = useState(() => String(food.serving_g ?? 100));
  const [pending, setPending] = useState(false);
  const [gramsError, setGramsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const grams = gramsText.trim() === '' ? NaN : Number(gramsText.trim());
  const valid = foodLogSchema.shape.grams.safeParse(grams).success;
  // Values are per 100 g; core does the math, the sheet only rounds for display.
  const m = entryMacros(food, valid ? grams : 0);

  const handleAdd = async () => {
    if (pending) return;
    if (!valid) {
      setGramsError('Enter grams above 0, up to 10,000.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onAdd(grams);
    } catch {
      setError('Could not add this food.');
      setPending(false);
    }
  };

  return (
    <Sheet
      closeDisabled={pending}
      onClose={onClose}
      subtitle={[food.brand, mealLabel].filter(Boolean).join(' · ')}
      title={food.name}
    >
      <Field
        autoFocus
        editable={!pending}
        error={gramsError ?? undefined}
        hint={food.serving_g ? `One serving is ${formatInt(food.serving_g)} g.` : undefined}
        keyboardType="decimal-pad"
        label="Grams"
        onChangeText={(v) => {
          setGramsText(v);
          setGramsError(null);
        }}
        onSubmitEditing={() => void handleAdd()}
        placeholder="100"
        returnKeyType="done"
        selectTextOnFocus
        value={gramsText}
      />

      <View accessibilityLabel={`${formatInt(m.kcal)} kcal, ${formatInt(m.protein_g)} g protein, ${formatInt(m.carbs_g)} g carbs, ${formatInt(m.fat_g)} g fat`} accessible style={styles.preview}>
        <View style={styles.kcal}>
          <Text style={[type.display, styles.ink]}>{formatInt(m.kcal)}</Text>
          <Text style={[type.small, styles.muted]}>kcal</Text>
        </View>
        <View style={styles.macros}>
          {(
            [
              ['Protein', m.protein_g],
              ['Carbs', m.carbs_g],
              ['Fat', m.fat_g],
            ] as const
          ).map(([label, g]) => (
            <View key={label} style={styles.macro}>
              <Text style={[type.stat, styles.ink]}>{formatInt(g)} g</Text>
              <Text style={[type.caption, styles.muted]}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.buttons}>
        {onEdit ? <Button disabled={pending} label="Edit food" onPress={onEdit} style={styles.edge} /> : null}
        <View style={styles.spacer} />
        <Button disabled={pending} label="Cancel" onPress={onClose} />
        <Button disabled={pending} icon="plus" label={pending ? 'Adding…' : 'Add'} onPress={() => void handleAdd()} variant="cream" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  preview: { gap: space.md },
  kcal: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  macros: { flexDirection: 'row', gap: space.sm },
  macro: { flex: 1, gap: 2, padding: space.md, borderRadius: radius.md, backgroundColor: colors.raised },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  spacer: { flex: 1 },
  edge: { marginLeft: -space.md },
  ink: { color: colors.ink, ...tabular },
  muted: { color: colors.inkMuted },
});
