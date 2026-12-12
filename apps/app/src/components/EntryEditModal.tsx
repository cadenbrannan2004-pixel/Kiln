import { foodLogSchema, type MealSummary } from '@kiln/core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DayEntry } from '../data/log';
import { mealLabel } from './MealSection';
import { colors, radius, space, type } from './theme';
import { Button, ErrorText, Field, ring, type PressState, Sheet } from './ui';

type Props = {
  entry: DayEntry | null;
  /** The day's meals, for moving the entry to another one. */
  meals: MealSummary[];
  onClose: () => void;
  onSave: (id: string, patch: { grams: number; meal_id: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function EntryEditModal({ entry, meals, onClose, onSave, onDelete }: Props) {
  if (!entry) return null;
  return (
    <EntryEditSheet
      key={entry.log.id}
      entry={entry}
      meals={meals}
      onClose={onClose}
      onDelete={onDelete}
      onSave={onSave}
    />
  );
}

function EntryEditSheet({
  entry,
  meals,
  onClose,
  onSave,
  onDelete,
}: Omit<Props, 'entry'> & { entry: DayEntry }) {
  const [gramsText, setGramsText] = useState(() => String(entry.log.grams));
  const [mealId, setMealId] = useState(entry.log.meal_id);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (pending) return;
    const parsed = Number(gramsText.trim());
    if (!foodLogSchema.shape.grams.safeParse(parsed).success) {
      setError('Enter grams above 0, up to 10,000.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(entry.log.id, { grams: parsed, meal_id: mealId });
      onClose();
    } catch {
      setError('Could not update entry.');
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onDelete(entry.log.id);
      onClose();
    } catch {
      setError('Could not delete entry.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Sheet closeDisabled={pending} onClose={onClose} subtitle={entry.food.brand ?? undefined} title={entry.food.name}>
      <Field
        editable={!pending}
        invalid={!!error}
        keyboardType="decimal-pad"
        label="Grams"
        onChangeText={(v) => {
          setGramsText(v);
          if (error) setError(null);
        }}
        onSubmitEditing={() => void handleSave()}
        placeholder="100"
        returnKeyType="done"
        value={gramsText}
      />

      <View style={styles.group}>
        <Text style={[type.caption, styles.muted]}>Meal</Text>
        <View accessibilityRole="radiogroup" style={styles.segments}>
          {meals.map((m) => {
            const selected = mealId === m.meal.id;
            return (
              <Pressable
                key={m.meal.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: pending }}
                disabled={pending}
                onPress={() => setMealId(m.meal.id)}
                style={(state) => {
                  const s = state as PressState;
                  return [styles.segment, selected && styles.segmentOn, ring(s.focused)];
                }}
              >
                <Text style={[type.small, selected ? styles.segmentTextOn : styles.soft]}>{mealLabel(m)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.buttons}>
        <Button disabled={pending} label="Delete" onPress={() => void handleDelete()} style={styles.delete} />
        <View style={styles.spacer} />
        <Button disabled={pending} label="Cancel" onPress={onClose} />
        <Button
          disabled={pending}
          label={pending ? 'Saving…' : 'Save'}
          onPress={() => void handleSave()}
          variant="cream"
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  segment: {
    minHeight: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.cream },
  segmentTextOn: { color: colors.onCream, fontWeight: '600' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  delete: { marginLeft: -space.md },
  spacer: { flex: 1 },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
});
