import {
  ageFromBirthYear,
  birthYearFromAge,
  type Bodyweight,
  bodyweightSchema,
  cmToFtIn,
  DEFAULT_RATE_PCT,
  expectedWeeklyKg,
  ftInToCm,
  type Goal,
  goalCalorieOffset,
  kgToLb,
  lbToKg,
  type Macros,
  macrosForKcal,
  type Profile,
  profileSchema,
  type Sex,
  type Targets,
  targetsSchema,
  type UnitPref,
} from '@kiln/core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../auth';
import { formatInt } from '../components/dates';
import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, Choices, ErrorText, Field, IconButton, Tile } from '../components/ui';
import { formatWeight, WeightCheckIn } from '../components/WeightCheckIn';
import {
  listBodyweight,
  loadProfile,
  loadTargets,
  logBodyweight,
  saveProfile,
  setTargets,
  suggestTargets,
  type WeightTrend,
  weightTrend,
} from '../data/targets';
import { localDate } from '../data/rows';
import { dbReady } from '../db/client';

const SEX = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
] as const;

const ACTIVITY = [
  { value: 1.2, label: 'Desk / No gym', description: 'Mostly sitting all day with little or no structured exercise (< 5k steps/day).' },
  { value: 1.375, label: '1–2 days/wk', description: 'Light workouts 1–2 days a week, or mostly desk work with daily walks (5–7k steps/day).' },
  { value: 1.55, label: '3–5 days/wk', description: 'Moderate training 3–5 days a week, or an active job on your feet most of the day (7–10k steps/day).' },
  { value: 1.725, label: '6–7 days/wk', description: 'Hard training 6–7 days a week, or regular gym sessions combined with an active job (10k+ steps/day).' },
  { value: 1.9, label: '2×/day or Athlete', description: 'Two-a-day or competitive training, or a physically demanding job plus daily hard workouts.' },
] as const;

const UNITS = [
  { value: 'kg', label: 'Metric · kg, cm' },
  { value: 'lb', label: 'Imperial · lb, ft/in' },
] as const;

const GOALS = [
  { value: 'cut', label: 'Cut' },
  { value: 'maintain', label: 'Maintain' },
  { value: 'bulk', label: 'Bulk' },
] as const;

const PACES = [
  { value: 0.25, label: 'Steady 0.25%/wk' },
  { value: 0.5, label: 'Standard 0.5%/wk' },
  { value: 0.75, label: 'Aggressive 0.75%/wk' },
] as const;

/** "+220" / "−440" kcal. */
const signedKcal = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatInt(Math.abs(n))}`;

const MIN_AGE = 13;
const MAX_AGE = 110;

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

type ProfileErrors = Partial<Record<'sex' | 'age' | 'height' | 'weight' | 'activity', string>>;

const round1 = (n: number) => Math.round(n * 10) / 10;
const showWeight = (kg: number, unit: UnitPref) => String(round1(unit === 'lb' ? kgToLb(kg) : kg));
const showHeight = (cm: number) => {
  const { ft, in: inches } = cmToFtIn(cm);
  return { cm: String(round1(cm)), ft: String(ft), in: String(inches) };
};

export default function TargetsScreen() {
  const userId = useUserId();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = localDate(0);

  const [sex, setSex] = useState<Sex | null>(null);
  const [unit, setUnit] = useState<UnitPref>('kg');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [feet, setFeet] = useState('');
  const [inches, setInches] = useState('');
  const [weight, setWeight] = useState('');
  // The exact values behind the rounded text, so an untouched field saves what was loaded, not its rounding.
  const [baseCm, setBaseCm] = useState<number | null>(null);
  const [baseKg, setBaseKg] = useState<number | null>(null);
  const [activity, setActivity] = useState<number | null>(null);
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});

  // The saved profile and weigh-ins the suggestion is computed from; goal and pace save the moment they're tapped.
  const [saved, setSaved] = useState<Profile | undefined>();
  const [goal, setGoal] = useState<Goal>('maintain');
  const [rate, setRate] = useState<number>(DEFAULT_RATE_PCT);
  const [rows, setRows] = useState<Bodyweight[]>([]);
  const [current, setCurrent] = useState<Targets | undefined>();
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
        const [p, all, t] = await Promise.all([loadProfile(db), listBodyweight(db), loadTargets(db, today)]);
        if (!live) return;
        const bw = all.at(-1);
        const u = p?.unit_pref ?? 'kg';
        setUnit(u);
        if (p) {
          setSex(p.sex);
          setAge(p.birth_year === null ? '' : String(ageFromBirthYear(p.birth_year, today)));
          if (p.height_cm !== null) {
            const h = showHeight(p.height_cm);
            setHeight(h.cm);
            setFeet(h.ft);
            setInches(h.in);
            setBaseCm(p.height_cm);
          }
          setActivity(p.activity_factor);
          setGoal(p.goal);
          if (p.goal_rate_pct !== null) setRate(p.goal_rate_pct);
        }
        setSaved(p);
        setRows(all);
        setCurrent(t);
        if (bw) {
          setWeight(showWeight(bw.kg, u));
          setBaseKg(bw.kg);
        }
        const tr = weightTrend(all, p ?? { goal: 'maintain', goal_rate_pct: null }, today);
        const base = t ?? (p && tr ? suggestTargets(p, tr.avgKg, today) : undefined);
        if (base) setTarget(toText(base));
      } catch {
        if (live) setError('Could not load your targets.');
      }
    })();
    return () => {
      live = false;
    };
  }, [today]);

  const goalFields = { goal, goal_rate_pct: goal === 'maintain' ? null : rate };
  const trend: WeightTrend | undefined = weightTrend(rows, goalFields, today);
  const suggestion = saved && trend ? suggestTargets({ ...saved, ...goalFields }, trend.avgKg, today) : undefined;
  const inUse = !!suggestion && !!current && (Object.keys(suggestion) as MacroKey[]).every((k) => suggestion[k] === current[k]);
  // Weekly: quiet for 7 days after targets change, so an applied nudge isn't offered again before the trend can move.
  const checkIn = trend?.adjustment?.deltaKcal && (!current || current.effective_from <= localDate(7)) ? trend.adjustment : undefined;

  const reloadWeights = async () => setRows(await listBodyweight(await dbReady));

  const handleGoal = async (nextGoal: Goal, nextRate: number) => {
    setGoal(nextGoal);
    setRate(nextRate);
    setError(null);
    try {
      const db = await dbReady;
      setSaved(await saveProfile(db, userId, { goal: nextGoal, goal_rate_pct: nextGoal === 'maintain' ? null : nextRate }));
    } catch {
      setError('Could not save your goal.');
    }
  };

  const handleLogWeight = async (kg: number) => {
    const db = await dbReady;
    await logBodyweight(db, userId, today, kg);
    setWeight(showWeight(kg, unit));
    setBaseKg(kg);
    await reloadWeights();
  };

  /** Saves `next` as today's targets in one tap (Use suggestion, check-in Apply). */
  const applyTargets = async (next: Macros) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const db = await dbReady;
      setCurrent(await setTargets(db, userId, { ...next, effective_from: today }));
      setTarget(toText(next));
      setTargetErrors({});
      setNotice(`Targets are now ${formatInt(next.kcal)} kcal a day, from today.`);
    } catch {
      setError('Could not save your targets.');
    } finally {
      setPending(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  /** Height in cm from the fields of the active unit; NaN when they don't make a height. */
  const heightCm = (): number => {
    if (baseCm !== null) {
      const shown = showHeight(baseCm);
      if (unit === 'kg' ? height.trim() === shown.cm : feet.trim() === shown.ft && inches.trim() === shown.in) return baseCm;
    }
    if (unit === 'kg') return num(height);
    const ft = num(feet);
    const inch = inches.trim() === '' ? 0 : num(inches);
    return Number.isInteger(ft) && ft >= 0 && inch >= 0 && inch < 12 ? ftInToCm(ft, inch) : NaN;
  };

  /** Weight in kg from the field in the active unit; NaN when it isn't a number. */
  const weightKg = (): number => {
    if (baseKg !== null && weight.trim() === showWeight(baseKg, unit)) return baseKg;
    return unit === 'lb' ? lbToKg(num(weight)) : num(weight);
  };

  const switchUnit = (next: UnitPref) => {
    if (next === unit) return;
    const cm = heightCm();
    const kg = weightKg();
    // A blank or invalid value can't be converted: clear it rather than let the other unit's old value reappear.
    const h = Number.isFinite(cm) && cm > 0 ? showHeight(cm) : null;
    setHeight(h?.cm ?? '');
    setFeet(h?.ft ?? '');
    setInches(h?.in ?? '');
    setBaseCm(h ? cm : null);
    const okKg = Number.isFinite(kg) && kg > 0;
    setWeight(okKg ? showWeight(kg, next) : '');
    setBaseKg(okKg ? kg : null);
    setUnit(next);
    setProfileErrors((e) => ({ ...e, height: undefined, weight: undefined }));
  };

  const handleSaveProfile = async () => {
    if (pending) return;
    const errors: ProfileErrors = {};
    if (!sex) errors.sex = 'Pick one.';
    const years = num(age);
    const birthYear = birthYearFromAge(years, today);
    if (!Number.isInteger(years) || years < MIN_AGE || years > MAX_AGE || !profileSchema.shape.birth_year.safeParse(birthYear).success) {
      errors.age = `Enter an age from ${MIN_AGE} to ${MAX_AGE}.`;
    }
    const cm = heightCm();
    if (!profileSchema.shape.height_cm.safeParse(cm).success) {
      errors.height = unit === 'lb' ? 'Enter feet and inches (0 to 11), up to 9 ft 10 in.' : 'Enter your height in cm, up to 300.';
    }
    const kg = weightKg();
    if (!bodyweightSchema.shape.kg.safeParse(kg).success) {
      errors.weight = unit === 'lb' ? 'Enter your weight in lb, up to 1,543.' : 'Enter your weight in kg, up to 700.';
    }
    if (activity === null) errors.activity = 'Pick one.';
    setProfileErrors(errors);
    if (Object.keys(errors).length || !sex || activity === null) return;

    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const db = await dbReady;
      const p = await saveProfile(db, userId, { sex, birth_year: birthYear, height_cm: cm, activity_factor: activity, unit_pref: unit });
      setBaseCm(cm);
      setBaseKg(kg);
      let all = rows;
      if (kg !== rows.at(-1)?.kg) {
        await logBodyweight(db, userId, today, kg);
        all = await listBodyweight(db);
        setRows(all);
      }
      setSaved(p);
      const tr = weightTrend(all, p, today);
      const s = tr ? suggestTargets(p, tr.avgKg, today) : undefined;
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

        <Tile style={styles.section}>
          <Choices disabled={pending} label="Goal" onChange={(g) => void handleGoal(g, rate)} options={GOALS} value={goal} />
          {goal !== 'maintain' ? (
            <>
              <Choices disabled={pending} label="Pace" onChange={(r) => void handleGoal(goal, r)} options={PACES} value={rate} />
              <Text accessibilityLiveRegion="polite" aria-live="polite" style={[type.small, styles.muted, tabular]}>
                {trend
                  ? `${signedKcal(goalCalorieOffset(goal, trend.avgKg, rate))} kcal a day · about ${formatWeight(expectedWeeklyKg(goal, trend.avgKg, rate), unit, true)} a week`
                  : 'Log your weight to see how many kcal a day this changes.'}
              </Text>
            </>
          ) : null}
        </Tile>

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
                disabled={pending || inUse}
                label={inUse ? 'In use' : 'Use suggestion'}
                onPress={() => void applyTargets(suggestion)}
                style={styles.start}
                variant="dark"
              />
            </>
          ) : (
            <Text style={[type.body, styles.onCream]}>Fill in About you below and save it to get a suggestion from your size and activity.</Text>
          )}
        </Tile>

        {checkIn ? (
          <Tile style={styles.section}>
            <View style={styles.headGroup}>
              <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
                Weekly check-in
              </Text>
              <Text style={[type.small, styles.soft, tabular]}>
                7-day avg moved {formatWeight(checkIn.actualWeeklyKg, unit, true)}/wk vs {formatWeight(checkIn.expectedWeeklyKg, unit, true)} target →
                suggest {signedKcal(checkIn.deltaKcal)} kcal/day.
              </Text>
            </View>
            <Button
              disabled={pending}
              label={`Apply ${signedKcal(checkIn.deltaKcal)} kcal`}
              onPress={() => {
                const base = current ?? suggestion;
                if (base && trend) void applyTargets(macrosForKcal(base.kcal + checkIn.deltaKcal, trend.avgKg));
              }}
              style={styles.start}
              variant="sand"
            />
          </Tile>
        ) : null}

        <WeightCheckIn onLog={handleLogWeight} today={today} trend={trend} unit={unit} />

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
          <Choices disabled={pending} label="Units" onChange={switchUnit} options={UNITS} value={unit} />
          <View style={styles.grid}>
            <View style={styles.cell}>
              <Field
                editable={!pending}
                error={profileErrors.age}
                keyboardType="number-pad"
                label="Age (years)"
                maxLength={3}
                onChangeText={(v) => {
                  setAge(v);
                  setProfileErrors((e) => ({ ...e, age: undefined }));
                }}
                value={age}
              />
            </View>
            {unit === 'kg' ? (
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
            ) : (
              <View style={[styles.cell, styles.pairCell]}>
                <View style={styles.pair}>
                  {(['ft', 'in'] as const).map((part) => (
                    <View key={part} style={styles.flex}>
                      <Field
                        editable={!pending}
                        invalid={!!profileErrors.height}
                        keyboardType={part === 'ft' ? 'number-pad' : 'decimal-pad'}
                        label={`Height (${part})`}
                        maxLength={part === 'ft' ? 1 : 4}
                        onChangeText={(v) => {
                          (part === 'ft' ? setFeet : setInches)(v);
                          setProfileErrors((e) => ({ ...e, height: undefined }));
                        }}
                        value={part === 'ft' ? feet : inches}
                      />
                    </View>
                  ))}
                </View>
                {profileErrors.height ? (
                  // Same look as a Field's own error line; the pair shares one message.
                  <Text accessibilityRole="alert" style={[type.caption, styles.fieldError]}>
                    {profileErrors.height}
                  </Text>
                ) : null}
              </View>
            )}
            <View style={styles.cell}>
              <Field
                editable={!pending}
                error={profileErrors.weight}
                keyboardType="decimal-pad"
                label={unit === 'lb' ? 'Weight (lb)' : 'Weight (kg)'}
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
          <Text accessibilityLiveRegion="polite" aria-live="polite" style={[type.small, styles.muted]}>
            {ACTIVITY.find((a) => a.value === activity)?.description ?? 'Pick the level closest to your typical week.'}
          </Text>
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
  pairCell: { flexBasis: 200, gap: space.sm },
  pair: { flexDirection: 'row', gap: space.sm },
  half: { flexGrow: 1, flexBasis: '40%' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  fieldError: { color: colors.accent },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
