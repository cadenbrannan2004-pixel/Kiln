import type { Exercise } from '@kiln/core';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { createCustomExercise, deleteExercise, listExercises } from '../data/training';
import { dbReady } from '../db/client';
import { colors, radius, space, type } from './theme';
import { Button, Choices, ErrorText, Field, ring, Sheet, type PressState } from './ui';

/** The seed's muscles (exerciseSeed.ts); a custom exercise picks one of these. */
export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'] as const;
const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'other'] as const;

export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MUSCLE_FILTER = [{ value: '', label: 'All' }, ...MUSCLES.map((m) => ({ value: m, label: titleCase(m) }))];

/** Search, filter by muscle, pick one; or create a custom exercise when nothing fits. */
export function ExercisePicker({ userId, onPick, onClose }: { userId: string; onPick: (e: Exercise) => void; onClose: () => void }) {
  // What's left of the window under the title, search and chips, so the sheet never overflows it.
  const maxHeight = Math.max(180, useWindowDimensions().height - 420);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [found, setFound] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState(0); // bumped after a create or delete to reload
  const req = useRef(0);

  useEffect(() => {
    const id = ++req.current;
    void (async () => {
      try {
        const rows = await listExercises(await dbReady, { query, muscle: muscle || undefined });
        if (req.current === id) setFound(rows);
      } catch {
        if (req.current === id) setError('Could not load exercises.');
      }
    })();
  }, [query, muscle, version]);

  const handleDelete = async (e: Exercise) => {
    try {
      await deleteExercise(await dbReady, userId, e.id);
      setVersion((v) => v + 1);
    } catch {
      setError(`Could not delete ${e.name}.`);
    }
  };

  if (creating) {
    return (
      <CreateSheet
        initialName={query.trim()}
        initialMuscle={muscle}
        onCancel={() => setCreating(false)}
        onCreated={(e) => {
          setCreating(false);
          // Shown at once: the search narrows to the new exercise.
          setQuery(e.name);
          setMuscle('');
          setVersion((v) => v + 1);
          setError(null);
        }}
        userId={userId}
      />
    );
  }

  return (
    <Sheet onClose={onClose} title="Add exercise">
      <Field
        autoCorrect={false}
        label="Search"
        onChangeText={setQuery}
        placeholder="Bench press"
        returnKeyType="search"
        value={query}
      />
      {/* One scrolling row of chips keeps the list tall on a phone. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Choices label="Muscle" onChange={setMuscle} options={MUSCLE_FILTER} value={muscle} />
      </ScrollView>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <ScrollView style={{ maxHeight }}>
        {found?.map((e) => (
          <View key={e.id} style={styles.row}>
            <Pressable
              accessibilityHint="Adds it to the workout"
              accessibilityLabel={`${e.name}, ${e.primary_muscle}${e.equipment ? `, ${e.equipment}` : ''}`}
              accessibilityRole="button"
              onPress={() => onPick(e)}
              style={(state) => {
                const s = state as PressState;
                return [styles.pick, (s.pressed || s.hovered) && styles.pressed, ring(s.focused)];
              }}
            >
              <Text numberOfLines={2} style={[type.body, styles.ink]}>
                {e.name}
              </Text>
              <Text style={[type.caption, styles.muted]}>
                {titleCase(e.primary_muscle)}
                {e.equipment ? ` · ${e.equipment}` : ''}
                {e.user_id ? ' · yours' : ''}
              </Text>
            </Pressable>
            {e.user_id === userId ? (
              <Button accessibilityLabel={`Delete ${e.name}`} label="Delete" onPress={() => void handleDelete(e)} />
            ) : null}
          </View>
        ))}
        {found && found.length === 0 ? <Text style={[type.body, styles.soft, styles.none]}>No exercise matches.</Text> : null}
      </ScrollView>
      <View style={styles.buttons}>
        <Button label="Create exercise" onPress={() => setCreating(true)} style={styles.push} variant="sand" />
        <Button label="Done" onPress={onClose} />
      </View>
    </Sheet>
  );
}

function CreateSheet({
  userId,
  initialName,
  initialMuscle,
  onCancel,
  onCreated,
}: {
  userId: string;
  initialName: string;
  initialMuscle: string;
  onCancel: () => void;
  onCreated: (e: Exercise) => void;
}) {
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<string | null>(initialMuscle || null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (pending) return;
    if (!name.trim()) return setError('Enter a name.');
    if (!muscle) return setError('Pick a muscle.');
    setPending(true);
    setError(null);
    try {
      onCreated(await createCustomExercise(await dbReady, userId, { name, primary_muscle: muscle, equipment }));
    } catch {
      setError('Could not create this exercise.');
      setPending(false);
    }
  };

  return (
    <Sheet closeDisabled={pending} onClose={onCancel} title="Create exercise">
      <Field autoFocus editable={!pending} label="Name" maxLength={200} onChangeText={setName} value={name} />
      <Choices
        label="Muscle"
        onChange={setMuscle}
        options={MUSCLES.map((m) => ({ value: m, label: titleCase(m) }))}
        value={muscle}
      />
      <Choices
        label="Equipment (optional)"
        onChange={(v) => setEquipment(v === equipment ? null : v)}
        options={EQUIPMENT.map((m) => ({ value: m, label: titleCase(m) }))}
        value={equipment}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={styles.buttons}>
        <Button disabled={pending} label="Cancel" onPress={onCancel} style={styles.push} />
        <Button disabled={pending} label={pending ? 'Saving…' : 'Create'} onPress={() => void handleSave()} variant="cream" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  pick: { flex: 1, minWidth: 0, minHeight: 52, justifyContent: 'center', paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.sm, gap: 2 },
  pressed: { backgroundColor: colors.raised },
  none: { paddingVertical: space.md },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  push: { marginRight: 'auto' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
});
