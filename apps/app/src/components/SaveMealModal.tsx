import type { MealSummary } from '@kiln/core';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { mealLabel } from './MealSection';
import { colors } from './theme';

type Props = {
  meal: MealSummary | null;
  onClose: () => void;
  onSave: (mealId: string, name: string) => Promise<void>;
};

export function SaveMealModal({ meal, onClose, onSave }: Props) {
  if (!meal) return null;
  return <SaveMealSheet key={meal.meal.id} meal={meal} onClose={onClose} onSave={onSave} />;
}

function SaveMealSheet({ meal, onClose, onSave }: Omit<Props, 'meal'> & { meal: MealSummary }) {
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = mealLabel(meal);

  const handleSave = async () => {
    if (pending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name for this meal.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(meal.meal.id, trimmed);
      onClose();
    } catch {
      setError('Could not save meal template.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Close" onPress={pending ? undefined : onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.sheet}>
          <Text style={styles.heading}>Save {label} as a template</Text>
          <Text style={styles.subtitle}>
            Reuse these items together later from Search or Meals.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Meal name</Text>
            <TextInput
              accessibilityLabel="Meal name"
              autoFocus
              editable={!pending}
              maxLength={200}
              onChangeText={(v) => {
                setName(v);
                if (error) setError(null);
              }}
              onSubmitEditing={() => void handleSave()}
              placeholder={`My usual ${label}`}
              placeholderTextColor="#A1A1AA"
              returnKeyType="done"
              style={[styles.input, error ? styles.inputError : null]}
              value={name}
            />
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
              <Text style={styles.saveText}>{pending ? 'Saving…' : 'Save meal'}</Text>
            </Pressable>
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
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkMuted,
    marginTop: -8,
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
  },
  inputError: {
    borderColor: colors.danger,
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 8,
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
