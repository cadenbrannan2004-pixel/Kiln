import { bodyweightSchema, type Macros, profileSchema, type Sex, targetsSchema } from '@kiln/core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../auth';
import { formatInt } from '../components/dates';
import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, Choices, ErrorText, Field, IconButton, Tile } from '../components/ui';
import { latestBodyweight, loadProfile, loadTargets, logBodyweight, saveProfile, setTargets, suggestTargets } from '../data/targets';
import { localDate } from '../data/rows';
import { dbReady } from '../db/client';

const SEX = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
] as const;

const ACTIVITY = [
  { value: 1.2, label: 'Sedentary' },
  { value: 1.375, label: 'Light' },
  { value: 1.55, label: 'Moderate' },
  { value: 1.725, label: 'Very active' },
  { value: 1.9, label: 'Extra' },
] as const;

type MacroKey = keyof Macros;
const MACROS: { key: MacroKey; label: string; unit: string; error: string; schema: Check }[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', error: 'Enter 0 to 20,000 kcal.', schema: targetsSchema.shape.kcal },
  { key: 'protein_g', label: 'Protein', unit: 'g', error: 'Enter 0 to 2,000 g.', schema: targetsSchema.shape.protein_g },
  { key: 'carbs_g', label: 'Carbs', unit: 'g', error: 'Enter 0 to 2,000 g.', schema: targetsSchema.shape.carbs_g },
  { key: 'fat_g', label: 'Fat', unit: 'g', error: 'Enter 0 to 2,000 g.', schema: targetsSchema.shape.fat_g },
];

type Check = { safeParse: (v: unknown) => { success: boolean } };
/** Empty text is NaN, not 0, so a blank field fails its check. */
const num = (text: string) => (text.trim() === '' ? NaN : Number(text.trim()));
const valid = (schema: Check, text: string) => schema.safeParse(num(text)).success;

type TargetText = Record<MacroKey, string>;
const EMPTY: TargetText = { kcal: '', protein_g: '', carbs_g: '', fat_g: '' };
const toText = (m: Macros): TargetText => ({
  kcal: String(Math.round(m.kcal)),
  protein_g: String(Math.round(m.protein_g)),
  carbs_g: String(Math.round(m.carbs_g)),
  fat_g: String(Math.round(m.fat_g)),
});

type ProfileErrors = Partial<Record<'sex' | 'birthYear' | 'height' | 'weight' | 'activity', string>>;

export default function TargetsScreen() {
  const userId = useUserId();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = localDate(0);
  const thisYear = Number(today.slice(0, 4));

  const [sex, setSex] = useState<Sex | null>(null);
  const [birthYear, setBirthYear] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [activity, setActivity] = useState<number | null>(null);
  const [latestKg, setLatestKg] = useState<number | null>(null);
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});

  const [suggestion, setSuggestion] = useState<Macros | undefined>();
  const [target, setTarget] = useState<TargetText>(EMPTY);
  const [targetErrors, setTargetErrors] = useState<Partial<Record<MacroKey, string>>>({});

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const db = await dbReady;
        const [p, bw, t] = await Promise.all([loadProfile(db), latestBodyweight(db), loadTargets(db, today)]);
        if (!live) return;
        if (p) {
          setSex(p.sex);
          setBirthYear(p.birth_year === null ? '' : String(p.birth_year));
          setHeight(p.height_cm === null ? '' : String(p.height_cm));
          setActivity(p.activity_factor);
        }
        if (bw) {
          setWeight(String(bw.kg));
          setLatestKg(bw.kg);
        }
        const s = p && bw ? suggestTargets(p, bw.kg, today) : undefined;
        setSuggestion(s);
        const base = t ?? s;
        if (base) setTarget(toText(base));
      } catch {
        if (live) setError('Could not load your targets.');
      }
    })();
    return () => {
      live = false;
    };
  }, [today]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const handleSaveProfile = async () => {
    if (pending) return;
    const errors: ProfileErrors = {};
    if (!sex) errors.sex = 'Pick one.';
    const year = num(birthYear);
    if (!valid(profileSchema.shape.birth_year, birthYear) || year > thisYear) errors.birthYear = `Enter a year from 1900 to ${thisYear}.`;
    if (!valid(profileSchema.shape.height_cm, height)) errors.height = 'Enter your height in cm, up to 300.';
    if (!valid(bodyweightSchema.shape.kg, weight)) errors.weight = 'Enter your weight in kg, up to 700.';
    if (activity === null) errors.activity = 'Pick one.';
    setProfileErrors(errors);
    if (Object.keys(errors).length || !sex || activity === null) return;

    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const db = await dbReady;
      const kg = num(weight);
      const p = await saveProfile(db, userId, { sex, birth_year: year, height_cm: num(height), activity_factor: activity });
      if (kg !== latestKg) {
        await logBodyweight(db, userId, today, kg);
        setLatestKg(kg);
      }
      const s = suggestTargets(p, kg, today);
      setSuggestion(s);
      if (s && Object.values(target).every((v) => v.trim() === '')) setTarget(toText(s));
      setNotice('Profile saved. The suggestion above is updated.');
    } catch {
      setError('Could not save your profile.');
    } finally {
      setPending(false);
    }
  };

  const handleSaveTargets = async () => {
    if (pending) return;
    const errors: Partial<Record<MacroKey, string>> = {};
    for (const m of MACROS) if (!valid(m.schema, target[m.key])) errors[m.key] = m.error;
    setTargetErrors(errors);
    if (Object.keys(errors).length) return;

    setPending(true);
    setError(null);
    try {
      const db = await dbReady;
      await setTargets(db, userId, {
        kcal: num(target.kcal),
        protein_g: num(target.protein_g),
        carbs_g: num(target.carbs_g),
        fat_g: num(target.fat_g),
        effective_from: today,
      });
      goBack();
    } catch {
      setError('Could not save your targets.');
      setPending(false);
    }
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
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
              Daily targets
            </Text>
            <Text style={[type.small, styles.muted]}>New targets apply from today.</Text>
          </View>
        </View>

        <Tile cream style={styles.suggest}>
          <Text style={[type.overline, styles.onCreamMuted]}>Suggested</Text>
          {suggestion ? (
            <>
              <View style={styles.kcalRow}>
                <Text style={[type.display, styles.onCream]}>{formatInt(suggestion.kcal)}</Text>
                <Text style={[type.small, styles.onCreamMuted]}>kcal a day</Text>
              </View>
              <Text style={[type.small, styles.onCream, tabular]}>
                {formatInt(suggestion.protein_g)} g protein · {formatInt(suggestion.carbs_g)} g carbs · {formatInt(suggestion.fat_g)} g fat
              </Text>
              <Button
                disabled={pending}
                label="Use suggestion"
                onPress={() => {
                  setTarget(toText(suggestion));
                  setTargetErrors({});
                }}
                style={styles.start}
                variant="dark"
              />
            </>
          ) : (
            <Text style={[type.body, styles.onCream]}>Fill in About you below and save it to get a suggestion from your size and activity.</Text>
          )}
        </Tile>

        <Tile style={styles.section}>
          <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
            Your targets
          </Text>
          <View style={styles.grid}>
            {MACROS.map((m) => (
              <View key={m.key} style={styles.half}>
                <Field
                  editable={!pending}
                  error={targetErrors[m.key]}
                  keyboardType="number-pad"
                  label={`${m.label} (${m.unit})`}
                  onChangeText={(v) => {
                    setTarget((t) => ({ ...t, [m.key]: v }));
                    setTargetErrors((e) => ({ ...e, [m.key]: undefined }));
                  }}
                  value={target[m.key]}
                />
              </View>
            ))}
          </View>
          <Button
            disabled={pending}
            label={pending ? 'Saving…' : 'Save targets'}
            onPress={() => void handleSaveTargets()}
            variant="cream"
          />
        </Tile>

        <Tile style={styles.section}>
          <View style={styles.headGroup}>
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
              About you
            </Text>
            <Text style={[type.small, styles.muted]}>Used only to suggest targets.</Text>
          </View>
          <Choices
            disabled={pending}
            label="Sex"
            onChange={(v) => {
              setSex(v);
              setProfileErrors((e) => ({ ...e, sex: undefined }));
            }}
            options={SEX}
            value={sex}
          />
          {profileErrors.sex ? <ErrorText>{profileErrors.sex}</ErrorText> : null}
          <View style={styles.grid}>
            <View style={styles.cell}>
              <Field
                editable={!pending}
                error={profileErrors.birthYear}
                keyboardType="number-pad"
                label="Birth year"
                maxLength={4}
                onChangeText={(v) => {
                  setBirthYear(v);
                  setProfileErrors((e) => ({ ...e, birthYear: undefined }));
                }}
                value={birthYear}
              />
            </View>
            <View style={styles.cell}>
              <Field
                editable={!pending}
                error={profileErrors.height}
                keyboardType="decimal-pad"
                label="Height (cm)"
                onChangeText={(v) => {
                  setHeight(v);
                  setProfileErrors((e) => ({ ...e, height: undefined }));
                }}
                value={height}
              />
            </View>
            <View style={styles.cell}>
              <Field
                editable={!pending}
                error={profileErrors.weight}
                keyboardType="decimal-pad"
                label="Weight (kg)"
                onChangeText={(v) => {
                  setWeight(v);
                  setProfileErrors((e) => ({ ...e, weight: undefined }));
                }}
                value={weight}
              />
            </View>
          </View>
          <Choices
            disabled={pending}
            label="Activity"
            onChange={(v) => {
              setActivity(v);
              setProfileErrors((e) => ({ ...e, activity: undefined }));
            }}
            options={ACTIVITY}
            value={activity}
          />
          {profileErrors.activity ? <ErrorText>{profileErrors.activity}</ErrorText> : null}
          <Button
            disabled={pending}
            label="Save and suggest"
            onPress={() => void handleSaveProfile()}
            style={styles.start}
            variant="sand"
          />
        </Tile>

        {notice ? <Text style={[type.small, styles.soft]}>{notice}</Text> : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.board },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: layout.gutter,
    width: '100%',
    maxWidth: layout.maxWidth + layout.gutter * 2,
    alignSelf: 'center',
    gap: space.md,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.sm },
  suggest: { gap: space.sm, padding: space.xl - 2 },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  start: { alignSelf: 'flex-start', marginTop: space.sm },
  section: { gap: space.lg, padding: space.xl - 2 },
  headGroup: { gap: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexGrow: 1, flexBasis: 130 },
  half: { flexGrow: 1, flexBasis: '40%' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
