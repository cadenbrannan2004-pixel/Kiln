import type { Exercise, UnitPref } from '@kiln/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../../auth';
import { ExercisePicker, titleCase } from '../../components/ExercisePicker';
import { colors, layout, space, type } from '../../components/theme';
import { Button, ErrorText, Field, IconButton, Sheet, Tile } from '../../components/ui';
import { parseWeight, showWeight, weightLimit } from '../../components/weight';
import { loadProfile } from '../../data/targets';
import { deleteWorkoutTemplate, getWorkoutTemplate, saveWorkoutTemplate, type TemplateItemInput } from '../../data/training';
import { dbReady } from '../../db/client';

type Item = { key: string; exercise: Exercise; sets: string; reps: string; kg: string };

let nextKey = 0;
const toText = (n: number | null) => (n === null ? '' : String(n));

/** '' is no target; anything else must be a whole number in range. */
function parseTarget(text: string, max: number): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined;
}

export default function TemplateScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const [loaded, setLoaded] = useState(!id);
  const [name, setName] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unit, setUnit] = useState<UnitPref>('kg');

  useEffect(() => {
    void (async () => {
      try {
        const db = await dbReady;
        const [profile, v] = await Promise.all([loadProfile(db), id ? getWorkoutTemplate(db, id) : undefined]);
        const u = profile?.unit_pref ?? 'kg';
        setUnit(u);
        if (!id) return;
        if (!v) return setError('This template no longer exists.');
        setName(v.template.name);
        setItems(
          v.items.map(({ item, exercise }) => ({
            key: String(nextKey++),
            exercise,
            sets: toText(item.target_sets),
            reps: toText(item.target_reps),
            kg: item.target_kg === null ? '' : showWeight(item.target_kg, u),
          })),
        );
        setLoaded(true);
      } catch {
        setError('Could not load this template.');
      }
    })();
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/workouts'));
  const update = (key: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (i: number, by: number) =>
    setItems((xs) => {
      const next = [...xs];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  const run = async (action: () => Promise<unknown>, failure: string) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await action();
      goBack();
    } catch {
      setError(failure);
      setPending(false);
    }
  };

  const handleSave = () => {
    if (!name.trim()) return setError('Enter a name for this template.');
    const parsed = items.map((x) => ({
      exercise_id: x.exercise.id,
      target_sets: parseTarget(x.sets, 100),
      target_reps: parseTarget(x.reps, 1000),
      target_kg: parseWeight(x.kg, unit),
    }));
    if (parsed.some((p) => p.target_sets === undefined || p.target_reps === undefined)) {
      return setError('Sets and reps are whole numbers (sets up to 100, reps up to 1000), or blank.');
    }
    if (parsed.some((p) => p.target_kg === undefined)) return setError(`Start weight is a number from 0 to ${weightLimit(unit)}, or blank.`);
    void run(
      async () => saveWorkoutTemplate(await dbReady, userId, { id, name, items: parsed as TemplateItemInput[] }),
      'Could not save this template.',
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxxl }]}
        keyboardShouldPersistTaps="handled"
        style={styles.flex}
      >
        <View style={styles.header}>
          <IconButton accessibilityLabel="Back" icon="left" onPress={goBack} />
          <Text accessibilityRole="header" style={[type.largeTitle, styles.ink, styles.flex]}>
            {id ? 'Edit template' : 'New template'}
          </Text>
        </View>

        {loaded ? (
          <>
            <Field editable={!pending} label="Name" maxLength={200} onChangeText={setName} placeholder="Push" value={name} />

            <Text aria-level={2} role="heading" style={[type.heading, styles.ink, styles.sectionHead]}>
              Exercises
            </Text>
            {items.length ? (
              items.map((x, i) => (
                <Tile key={x.key} style={styles.item}>
                  <View style={styles.itemHead}>
                    <View style={styles.flex}>
                      <Text numberOfLines={2} style={[type.bodyStrong, styles.ink]}>
                        {x.exercise.name}
                      </Text>
                      <Text style={[type.caption, styles.muted]}>{titleCase(x.exercise.primary_muscle)}</Text>
                    </View>
                    <IconButton accessibilityLabel={`Move ${x.exercise.name} up`} disabled={i === 0} icon="up" onPress={() => move(i, -1)} size={36} />
                    <IconButton
                      accessibilityLabel={`Move ${x.exercise.name} down`}
                      disabled={i === items.length - 1}
                      icon="down"
                      onPress={() => move(i, 1)}
                      size={36}
                    />
                    <IconButton
                      accessibilityLabel={`Remove ${x.exercise.name}`}
                      icon="close"
                      onPress={() => setItems((xs) => xs.filter((y) => y.key !== x.key))}
                      size={36}
                    />
                  </View>
                  <View style={styles.targets}>
                    <View style={styles.flex}>
                      <Field inputMode="numeric" label="Sets" maxLength={3} onChangeText={(sets) => update(x.key, { sets })} placeholder="3" value={x.sets} />
                    </View>
                    <Text style={[type.body, styles.muted, styles.times]}>×</Text>
                    <View style={styles.flex}>
                      <Field inputMode="numeric" label="Reps" maxLength={4} onChangeText={(reps) => update(x.key, { reps })} placeholder="8" value={x.reps} />
                    </View>
                    <Text style={[type.body, styles.muted, styles.times]}>@</Text>
                    <View style={styles.flex}>
                      <Field
                        accessibilityHint="Optional. Prefills the first set of a workout."
                        inputMode="decimal"
                        label={`Start ${unit}`}
                        maxLength={7}
                        onChangeText={(kg) => update(x.key, { kg })}
                        placeholder="—"
                        value={x.kg}
                      />
                    </View>
                  </View>
                </Tile>
              ))
            ) : (
              <Tile style={styles.item}>
                <Text style={[type.body, styles.soft]}>No exercises yet. Add them in the order you train them.</Text>
              </Tile>
            )}
            <Button icon="plus" label="Add exercise" onPress={() => setPicking(true)} style={styles.start} variant="raised" />
          </>
        ) : null}

        {error ? <ErrorText>{error}</ErrorText> : null}

        {loaded ? (
          <View style={styles.buttons}>
            {id ? <Button disabled={pending} label="Delete" onPress={() => setConfirming(true)} style={styles.push} /> : null}
            <Button disabled={pending} label="Cancel" onPress={goBack} style={id ? undefined : styles.push} />
            <Button disabled={pending} label={pending ? 'Saving…' : 'Save'} onPress={handleSave} variant="cream" />
          </View>
        ) : null}
      </ScrollView>

      {picking ? (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(exercise) => {
            setItems((xs) => [...xs, { key: String(nextKey++), exercise, sets: '', reps: '', kg: '' }]);
            setPicking(false);
          }}
          userId={userId}
        />
      ) : null}

      {confirming && id ? (
        <Sheet closeDisabled={pending} onClose={() => setConfirming(false)} subtitle="Past workouts keep their sets." title={`Delete ${name.trim() || 'this template'}?`}>
          <View style={styles.buttons}>
            <Button disabled={pending} label="Cancel" onPress={() => setConfirming(false)} style={styles.push} />
            <Button
              disabled={pending}
              label="Delete"
              onPress={() => void run(async () => deleteWorkoutTemplate(await dbReady, userId, id), 'Could not delete this template.')}
              variant="primary"
            />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.board },
  flex: { flex: 1, minWidth: 0 },
  content: {
    paddingHorizontal: layout.gutter,
    width: '100%',
    maxWidth: layout.maxWidth + layout.gutter * 2,
    alignSelf: 'center',
    gap: space.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  sectionHead: { marginTop: space.md },
  item: { padding: space.lg, gap: space.md },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  targets: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  times: { paddingBottom: space.md },
  start: { alignSelf: 'flex-start' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.md },
  push: { marginRight: 'auto' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
});
