import type { Food, NewFood } from '@kiln/core';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../auth';
import { AddFoodSheet, type PickedFood } from '../components/AddFoodSheet';
import { mealLabel } from '../components/MealSection';
import { formatClock12, formatInt } from '../components/dates';
import { targetFromParams } from '../components/searchTarget';
import { colors, layout, radius, space, tabular, type } from '../components/theme';
import { Button, ErrorText, Field, IconButton, ring, type PressState, Tile } from '../components/ui';
import { pickRemote, searchFoods } from '../data/foodSearch';
import { recentFoods, searchLocalFoods } from '../data/foods';
import { loadDay, logFood, resolveMeal } from '../data/log';
import { dbReady } from '../db/client';

/** Results of the last submitted search; `q` is the term it ran for. */
type Remote = { q: string; foods: NewFood[]; offline: boolean };

export default function SearchScreen() {
  const userId = useUserId();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { meal, date, at } = useLocalSearchParams<{ meal?: string; date?: string; at?: string }>();
  const target = useMemo(() => targetFromParams({ meal, date, at }), [meal, date, at]);

  // For a link to an existing meal: its label, or null when it no longer exists.
  const [found, setFound] = useState<{ id: string; label: string | null } | null>(null);
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<Food[] | null>(null);
  const [local, setLocal] = useState<Food[]>([]);
  const [remote, setRemote] = useState<Remote | null>(null);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<PickedFood | null>(null);
  const [error, setError] = useState<string | null>(null);
  const localReq = useRef(0);
  const remoteReq = useRef(0);

  const term = query.trim();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    if (!target || !('meal_id' in target)) return;
    let live = true;
    void (async () => {
      let l: string | null = null;
      try {
        const db = await dbReady;
        const { meal: m } = await resolveMeal(db, userId, target);
        const summary = (await loadDay(db, m.date)).meals.find((s) => s.meal.id === m.id);
        if (summary) l = mealLabel(summary);
      } catch {
        // a missing or deleted meal: l stays null
      }
      if (live) setFound({ id: target.meal_id, label: l });
    })();
    return () => {
      live = false;
    };
  }, [target, userId]);

  // Which meal this adds to: "Meal 2 · 12:30 PM" for an existing one, "New meal · 6:42 PM" otherwise.
  // Derived from the current target, so a changed link never shows the last one's label or error.
  const existing = target && 'meal_id' in target ? (found?.id === target.meal_id ? found : undefined) : undefined;
  const label = !target ? null : 'meal_id' in target ? (existing?.label ?? null) : `New meal · ${formatClock12(target.minute_of_day)}`;
  const linkError = !target
    ? 'This link does not say which meal to add to.'
    : existing && existing.label === null
      ? 'This meal no longer exists.'
      : null;

  // A new term drops a search still running for the old one, so its results never land under the new term.
  const changeQuery = (q: string) => {
    setQuery(q);
    if (q.trim() === term) return;
    remoteReq.current++;
    setSearching(false);
    if (q.trim() === '') setLocal([]);
  };

  // Both lists reload on focus too, so a food created, edited or deleted on its own screen shows at once.
  useFocusEffect(
    useCallback(() => {
      void (async () => {
        try {
          setRecents(await recentFoods(await dbReady));
        } catch {
          setRecents([]);
          setError('Could not load your recent foods.');
        }
      })();
    }, []),
  );

  // Saved foods filter as you type; the online sources only run on submit (Open Food Facts allows 10 a minute).
  useFocusEffect(
    useCallback(() => {
      const id = ++localReq.current; // also drops a lookup still running for an older term
      if (term === '') return; // recents show instead
      void (async () => {
        try {
          const found = await searchLocalFoods(await dbReady, term);
          if (localReq.current === id) setLocal(found);
        } catch {
          if (localReq.current === id) setError('Could not search your saved foods.');
        }
      })();
    }, [term]),
  );

  const handleSubmit = async () => {
    if (term === '' || searching) return;
    const id = ++remoteReq.current;
    setSearching(true);
    setError(null);
    try {
      const r = await searchFoods(await dbReady, term);
      if (remoteReq.current !== id) return;
      setLocal(r.local);
      setRemote({ q: term, foods: r.remote, offline: r.offline });
    } catch {
      if (remoteReq.current === id) setError('Could not search right now.');
    } finally {
      if (remoteReq.current === id) setSearching(false);
    }
  };

  const handleAdd = async (grams: number) => {
    if (!target || !picked) return;
    const db = await dbReady;
    // A search result is saved first, so it can be logged and found offline next time.
    const food = 'id' in picked ? picked : await pickRemote(db, userId, picked);
    await logFood(db, userId, target, { food_id: food.id, grams });
    setPicked(null);
    router.dismissTo('/'); // Today, also when a later screen (scan) opened this step
  };

  const shown = remote && remote.q === term ? remote : null;
  const usda = shown?.foods.filter((f) => f.source === 'usda') ?? [];
  const off = shown?.foods.filter((f) => f.source === 'off') ?? [];
  const nothing = local.length === 0 && usda.length === 0 && off.length === 0;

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
              Add food
            </Text>
            {label ? <Text style={[type.small, tabular, styles.sand]}>{label}</Text> : null}
          </View>
        </View>

        {linkError ? (
          <Tile style={styles.section}>
            <ErrorText>{linkError}</ErrorText>
            <Button label="Back to Today" onPress={() => router.replace('/')} style={styles.start} variant="sand" />
          </Tile>
        ) : (
          <>
            <View style={styles.searchRow}>
              <View style={styles.flex}>
                <Field
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  label="Search foods"
                  maxLength={100}
                  onChangeText={changeQuery}
                  onSubmitEditing={() => void handleSubmit()}
                  placeholder="Chicken breast, oats, a brand…"
                  returnKeyType="search"
                  value={query}
                />
              </View>
              <Button
                disabled={term === '' || searching}
                label="Search"
                onPress={() => void handleSubmit()}
                style={styles.searchButton}
                variant="cream"
              />
            </View>

            <View style={styles.links}>
              <Button accessibilityHint="Not available yet" disabled label="Scan barcode" variant="raised" />
              <Button
                label="Create food"
                onPress={() => router.push({ pathname: '/food/new', params: term ? { name: term } : {} })}
                variant="raised"
              />
            </View>

            {error ? <ErrorText>{error}</ErrorText> : null}

            {term === '' ? (
              recents === null ? null : recents.length ? (
                <FoodSection foods={recents} onPick={setPicked} title="Recent" />
              ) : (
                <Note>Foods you add show up here. Search for one to start.</Note>
              )
            ) : (
              <>
                {local.length ? <FoodSection foods={local} onPick={setPicked} title="Saved foods" /> : null}
                {searching ? (
                  <View accessibilityLiveRegion="polite" style={styles.loading}>
                    <ActivityIndicator color={colors.inkMuted} />
                    <Text style={[type.small, styles.muted]}>Searching USDA and Open Food Facts…</Text>
                  </View>
                ) : shown?.offline ? (
                  <Note>Can&apos;t reach USDA or Open Food Facts right now, so only your saved foods are shown.</Note>
                ) : shown && term.length < 2 ? (
                  <Note>Type at least 2 letters to search USDA and Open Food Facts.</Note>
                ) : shown ? (
                  <>
                    {usda.length ? <FoodSection foods={usda} onPick={setPicked} title="USDA" /> : null}
                    {off.length ? <FoodSection foods={off} onPick={setPicked} title="Open Food Facts" /> : null}
                    {nothing ? <Note>{`No foods match “${term}”.`}</Note> : null}
                  </>
                ) : local.length === 0 ? (
                  <Note>No saved foods match. Press Search to look in USDA and Open Food Facts.</Note>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      {picked && label ? (
        <AddFoodSheet
          food={picked}
          mealLabel={label}
          onAdd={handleAdd}
          onClose={() => setPicked(null)}
          onEdit={
            'id' in picked
              ? () => {
                  setPicked(null);
                  router.push(`/food/${picked.id}`);
                }
              : undefined
          }
        />
      ) : null}
    </View>
  );
}

function Note({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={[type.small, styles.muted, styles.note]}>
      {children}
    </Text>
  );
}

const foodKey = (f: PickedFood, i: number) => ('id' in f ? f.id : `${f.source}:${f.source_id ?? ''}:${i}`);

function FoodSection({ title, foods, onPick }: { title: string; foods: PickedFood[]; onPick: (f: PickedFood) => void }) {
  return (
    <Tile style={styles.section}>
      <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
        {title}
      </Text>
      <View style={styles.list}>
        {foods.map((f, i) => {
          const kcal = `${formatInt(f.kcal_100g)} kcal / 100 g`;
          return (
            <Pressable
              key={foodKey(f, i)}
              accessibilityHint="Choose an amount and add it"
              accessibilityLabel={`${f.name}${f.brand ? `, ${f.brand}` : ''}, ${kcal}`}
              accessibilityRole="button"
              onPress={() => onPick(f)}
              style={(state) => {
                const s = state as PressState;
                return [styles.row, (s.pressed || s.hovered) && styles.rowPressed, ring(s.focused)];
              }}
            >
              <View style={styles.flex}>
                <Text numberOfLines={2} style={[type.body, styles.ink]}>
                  {f.name}
                </Text>
                {f.brand ? (
                  <Text numberOfLines={1} style={[type.caption, styles.muted]}>
                    {f.brand}
                  </Text>
                ) : null}
              </View>
              <Text style={[type.caption, tabular, styles.soft]}>{kcal}</Text>
            </Pressable>
          );
        })}
      </View>
    </Tile>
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
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  searchButton: { minHeight: 48 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  section: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  list: { borderTopWidth: 1, borderTopColor: colors.line },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 54,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    marginHorizontal: -space.sm,
    borderRadius: radius.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowPressed: { backgroundColor: colors.raised },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  note: { paddingVertical: space.sm },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  sand: { color: colors.sand, fontWeight: '600' },
});
