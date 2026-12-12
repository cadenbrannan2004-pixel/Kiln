import type { MealSummary } from '@kiln/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { mealLabel } from './MealSection';
import { space } from './theme';
import { Button, ErrorText, Field, Sheet } from './ui';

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
    <Sheet
      closeDisabled={pending}
      onClose={onClose}
      subtitle="Reuse these items together later from Search or Meals."
      title={`Save ${mealLabel(meal)} as a template`}
    >
      <Field
        autoFocus
        editable={!pending}
        invalid={!!error}
        label="Meal name"
        maxLength={200}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(null);
        }}
        onSubmitEditing={() => void handleSave()}
        placeholder="My usual breakfast"
        returnKeyType="done"
        value={name}
      />

      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.buttons}>
        <Button disabled={pending} label="Cancel" onPress={onClose} />
        <Button
          disabled={pending}
          label={pending ? 'Saving…' : 'Save meal'}
          onPress={() => void handleSave()}
          variant="cream"
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.xs },
});
