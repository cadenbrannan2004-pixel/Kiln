import { foodLogSchema, type MealSummary } from '@kiln/core';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { DayEntry } from '../data/log';
import { mealLabel } from './MealSection';
import { colors } from './theme';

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
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Close" onPress={pending ? undefined : onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.sheet}>
          <Text numberOfLines={2} style={styles.heading}>
            {entry.food.name}
          </Text>
          {entry.food.brand ? <Text style={styles.brand}>{entry.food.brand}</Text> : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Grams</Text>
            <TextInput
              accessibilityLabel="Grams"
              editable={!pending}
              keyboardType="decimal-pad"
              onChangeText={(v) => {
                setGramsText(v);
                if (error) setError(null);
              }}
              onSubmitEditing={() => void handleSave()}
              placeholder="100"
              placeholderTextColor="#A1A1AA"
              returnKeyType="done"
              style={[styles.input, error ? styles.inputError : null]}
              value={gramsText}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Meal</Text>
            <View style={styles.slotGrid}>
              {meals.map((m) => {
                const selected = mealId === m.meal.id;
                return (
                  <Pressable
                    key={m.meal.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={pending}
                    onPress={() => setMealId(m.meal.id)}
                    style={[styles.slotPill, selected && styles.slotPillSelected]}
                  >
                    <Text style={[styles.slotPillText, selected && styles.slotPillTextSelected]}>{mealLabel(m)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          ) : null}

          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              disabled={pending}
              onPress={() => void handleDelete()}
              style={({ pressed }) => [styles.deleteButton, (pressed || pending) && styles.disabled]}
            >
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>

            <View style={styles.rightButtons}>
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={onClose}
                style={({ pressed }) => [styles.cancelButton, (pressed || pending) && styles.disabled]}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => void handleSave()}
                style={({ pressed }) => [styles.saveButton, (pressed || pending) && styles.disabled]}
              >
                <Text style={styles.saveText}>{pending ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(24, 24, 27, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 14,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  brand: {
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: -10,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surfaceMuted,
    fontVariant: ['tabular-nums'],
  },
  inputError: {
    borderColor: colors.danger,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
  },
  slotPillSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  slotPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  slotPillTextSelected: {
    color: colors.accent,
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  rightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
  },
  cancelButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  saveButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: colors.accent,
  },
  saveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  disabled: {
    opacity: 0.55,
  },
});
