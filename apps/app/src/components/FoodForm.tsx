import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Basis, convertBasis, type FoodErrors, type FoodText, type FoodValues, readFoodForm } from './foodValues';
import { colors, layout, space, type } from './theme';
import { Button, Choices, ErrorText, Field, IconButton, Tile } from './ui';

export const EMPTY_FOOD: FoodText = { name: '', brand: '', serving: '', kcal: '', protein: '', carbs: '', fat: '' };

const BASIS = [
  { value: '100g', label: 'Per 100 g' },
  { value: 'serving', label: 'Per serving' },
] as const;

const VALUE_FIELDS = [
  { key: 'kcal', label: 'Calories (kcal)' },
  { key: 'protein', label: 'Protein (g)' },
  { key: 'carbs', label: 'Carbs (g)' },
  { key: 'fat', label: 'Fat (g)' },
] as const;

/** Header with a back button over a scrolling column; the food screens share it. */
export function FoodScreen({ title, subtitle, onBack, children }: { title: string; subtitle?: string; onBack: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxxl }]}
        keyboardShouldPersistTaps="handled"
        style={styles.flex}
      >
        <View style={styles.header}>
          <IconButton accessibilityLabel="Back" icon="left" onPress={onBack} />
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
              {title}
            </Text>
            {subtitle ? <Text style={[type.small, styles.sand]}>{subtitle}</Text> : null}
          </View>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

type Props = {
  initial: FoodText;
  /** Shown above the buttons, e.g. that an edit also changes past entries. */
  note?: string;
  submitLabel: string;
  onSubmit: (values: FoodValues) => Promise<void>;
  onDelete?: () => Promise<void>;
};

/** Name, brand, serving size and the four values, typed per 100 g or per serving; saves per 100 g. */
export function FoodForm({ initial, note, submitLabel, onSubmit, onDelete }: Props) {
  const [text, setText] = useState(initial);
  const [basis, setBasis] = useState<Basis>('100g');
  const [errors, setErrors] = useState<FoodErrors>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (key: keyof FoodText) => (v: string) => {
    setText((t) => ({ ...t, [key]: v }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const run = async (action: () => Promise<void>, failure: string) => {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(failure);
      setPending(false);
    }
  };

  const handleSubmit = () => {
    if (pending) return;
    const r = readFoodForm(text, basis);
    setErrors(r.errors);
    if (r.values) void run(() => onSubmit(r.values as FoodValues), 'Could not save this food.');
  };

  return (
    <>
      <Tile style={styles.section}>
        <Field
          autoFocus={initial.name === ''}
          editable={!pending}
          error={errors.name}
          label="Name"
          maxLength={200}
          onChangeText={edit('name')}
          placeholder="Overnight oats"
          value={text.name}
        />
        <View style={styles.grid}>
          <View style={styles.cell}>
            <Field editable={!pending} error={errors.brand} label="Brand (optional)" maxLength={200} onChangeText={edit('brand')} value={text.brand} />
          </View>
          <View style={styles.cell}>
            <Field
              editable={!pending}
              error={errors.serving}
              keyboardType="decimal-pad"
              label="Serving size (g, optional)"
              onChangeText={edit('serving')}
              value={text.serving}
            />
          </View>
        </View>
      </Tile>

      <Tile style={styles.section}>
        <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
          Nutrition
        </Text>
        <Choices
          disabled={pending}
          label="Values are"
          onChange={(v) => {
            setText((t) => convertBasis(t, basis, v));
            setBasis(v);
            setErrors((e) => ({ ...e, serving: undefined, kcal: undefined, protein: undefined, carbs: undefined, fat: undefined }));
          }}
          options={BASIS}
          value={basis}
        />
        <View style={styles.grid}>
          {VALUE_FIELDS.map((f) => (
            <View key={f.key} style={styles.half}>
              <Field
                editable={!pending}
                error={errors[f.key]}
                keyboardType="decimal-pad"
                label={f.label}
                onChangeText={edit(f.key)}
                onSubmitEditing={handleSubmit}
                value={text[f.key]}
              />
            </View>
          ))}
        </View>
      </Tile>

      {note ? <Text style={[type.small, styles.muted]}>{note}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.buttons}>
        {onDelete ? (
          <Button
            disabled={pending}
            label="Delete food"
            onPress={() => void run(onDelete, 'Could not delete this food.')}
            style={styles.delete}
          />
        ) : null}
        <View style={styles.flex} />
        <Button disabled={pending} label={pending ? 'Saving…' : submitLabel} onPress={handleSubmit} variant="cream" />
      </View>
    </>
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
  section: { gap: space.lg, padding: space.xl - 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexGrow: 1, flexBasis: 160 },
  half: { flexGrow: 1, flexBasis: '40%' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  delete: { marginLeft: -space.md },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  sand: { color: colors.sand, fontWeight: '600' },
});
