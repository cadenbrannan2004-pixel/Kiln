import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatClock12, parseTimeInput } from './dates';
import { space } from './theme';
import { Button, ErrorText, Field, Sheet } from './ui';

type Props = {
  /** What the sheet is for: the next meal's start time, or an existing meal's. */
  title: string;
  minute: number;
  onClose: () => void;
  onSave: (minute: number) => Promise<void> | void;
  /** Present for an existing meal: deletes it with all its foods. */
  onDelete?: () => Promise<void>;
};

export function MealTimeModal({ title, minute, onClose, onSave, onDelete }: Props) {
  const [text, setText] = useState(() => formatClock12(minute));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void> | void, failure: string) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch {
      setError(failure);
    } finally {
      setPending(false);
    }
  };

  const handleSave = () => {
    const parsed = parseTimeInput(text);
    if (parsed === null) {
      setError('Enter a time like 6:30 PM or 18:30.');
      return;
    }
    void run(() => onSave(parsed), 'Could not change the time.');
  };

  return (
    <Sheet closeDisabled={pending} onClose={onClose} subtitle="Meals sort by time, so the numbers follow it." title={title}>
      <Field
        autoFocus
        editable={!pending}
        hint="12-hour or 24-hour, e.g. 6:30 PM or 18:30"
        invalid={!!error}
        label="Time"
        onChangeText={(v) => {
          setText(v);
          if (error) setError(null);
        }}
        onSubmitEditing={handleSave}
        returnKeyType="done"
        selectTextOnFocus
        value={text}
      />

      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.buttons}>
        {onDelete ? (
          <Button disabled={pending} label="Delete meal" onPress={() => void run(onDelete, 'Could not delete the meal.')} style={styles.edge} />
        ) : null}
        <View style={styles.spacer} />
        <Button disabled={pending} label="Cancel" onPress={onClose} />
        <Button disabled={pending} label={pending ? 'Saving…' : 'Save'} onPress={handleSave} variant="cream" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  edge: { marginLeft: -space.md },
  spacer: { flex: 1 },
});
