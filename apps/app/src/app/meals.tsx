import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MealTemplateRow } from '../components/MealTemplateRow';
import { colors, layout, space, type } from '../components/theme';
import { Button, ErrorText, Field, IconButton, Sheet, Tile } from '../components/ui';
import { deleteMealTemplate, listMealTemplates, type MealTemplateView, renameMealTemplate } from '../data/meals';
import { dbReady } from '../db/client';

export default function MealsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [templates, setTemplates] = useState<MealTemplateView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<MealTemplateView | null>(null);

  const refresh = useCallback(async () => {
    try {
      setTemplates(await listMealTemplates(await dbReady));
      setError(null);
    } catch {
      setTemplates([]);
      setError('Could not load your saved meals.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxxl }]}
        style={styles.flex}
      >
        <View style={styles.header}>
          <IconButton accessibilityLabel="Back" icon="left" onPress={goBack} />
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
              Saved meals
            </Text>
            <Text style={[type.small, styles.muted]}>Log one from Add food in a single tap.</Text>
          </View>
        </View>

        {error ? <ErrorText>{error}</ErrorText> : null}

        {templates === null ? null : templates.length ? (
          <Tile style={styles.section}>
            {templates.map((v, i) => (
              <MealTemplateRow
                key={v.template.id}
                hint="Rename or delete"
                last={i === templates.length - 1}
                onPress={() => setEditing(v)}
                view={v}
              />
            ))}
          </Tile>
        ) : (
          <Tile style={styles.empty}>
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
              No saved meals yet
            </Text>
            <Text style={[type.body, styles.soft]}>
              On Today, open a meal and tap Save meal. It shows up here and under Add food, ready to log again.
            </Text>
            <Button label="Back to Today" onPress={() => router.replace('/')} style={styles.start} variant="sand" />
          </Tile>
        )}
      </ScrollView>

      {editing ? (
        <EditSheet
          key={editing.template.id}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void refresh();
          }}
          view={editing}
        />
      ) : null}
    </View>
  );
}

function EditSheet({ view, onClose, onDone }: { view: MealTemplateView; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(view.template.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, failure: string) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch {
      setError(failure);
      setPending(false);
    }
  };

  const handleRename = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name for this meal.');
    if (trimmed === view.template.name) return onClose();
    void run(async () => renameMealTemplate(await dbReady, view.template.id, trimmed), 'Could not rename this meal.');
  };

  return (
    <Sheet closeDisabled={pending} onClose={onClose} title={view.template.name}>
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
        onSubmitEditing={handleRename}
        returnKeyType="done"
        value={name}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={styles.buttons}>
        <Button
          disabled={pending}
          label="Delete"
          onPress={() => void run(async () => deleteMealTemplate(await dbReady, view.template.id), 'Could not delete this meal.')}
          style={styles.push}
        />
        <Button disabled={pending} label="Cancel" onPress={onClose} />
        <Button disabled={pending} label={pending ? 'Saving…' : 'Save'} onPress={handleRename} variant="cream" />
      </View>
    </Sheet>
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
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.sm },
  section: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.sm },
  empty: { gap: space.md, padding: space.xl - 2 },
  start: { alignSelf: 'flex-start', marginTop: space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  push: { marginRight: 'auto' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
});
