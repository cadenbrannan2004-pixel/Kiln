import type { Food, NewFood } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../auth';
import { AddFoodSheet, type PickedFood } from '../components/AddFoodSheet';
import { formatInt } from '../components/dates';
import { MealTemplateRow } from '../components/MealTemplateRow';
import { colors, layout, radius, space, tabular, type } from '../components/theme';
import { Button, ErrorText, Field, IconButton, ring, type PressState, Tile } from '../components/ui';
import { useMealTarget } from '../components/useMealTarget';
import { pickRemote, searchFoods } from '../data/foodSearch';
import { recentFoods, searchLocalFoods } from '../data/foods';
import { logFood } from '../data/log';
import { listMealTemplates, logMealTemplate, type MealTemplateView } from '../data/meals';
import { dbReady } from '../db/client';

/** Results of the last online search; `q` is the term it ran for. Kept on screen while the next one runs. */
type Remote = { q: string; foods: NewFood[]; offline: boolean };

export default function SearchScreen() {
  const userId = useUserId();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { target, label, linkError, params } = useMealTarget(userId);

  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<Food[] | null>(null);
  const [templates, setTemplates] = useState<MealTemplateView[]>([]);
  const [logging, setLogging] = useState(false);
  const [local, setLocal] = useState<Food[]>([]);
  const [remote, setRemote] = useState<Remote | null>(null);
  const [picked, setPicked] = useState<PickedFood | null>(null);
  const [error, setError] = useState<string | null>(null);
  const localReq = useRef(0);
  const remoteReq = useRef(0);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const term = query.trim();
  const canSearchOnline = term.length >= 2 && term.length <= 100;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // A new term drops a search still running for the old one (its results stay up until the new ones land);
  // an emptied field drops both lists, so the next search never opens on an unrelated one.
  const changeQuery = (q: string) => {
    setQuery(q);
    if (q.trim() === term) return;
    remoteReq.current++;
    if (q.trim() === '') {
      setLocal([]);
      setRemote(null);
    }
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
      void (async () => {
        try {
          setTemplates(await listMealTemplates(await dbReady));
        } catch {
          setError('Could not load your saved meals.');
        }
      })();
    }, []),
  );

  // Saved and everyday foods filter on every keystroke; online search waits for a 400 ms pause (or Enter).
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

  // Only the newest request lands. Repeats come from searchFoods' cache, so Enter then the debounce costs one request.
  const searchOnline = useCallback(async (q: string) => {
    clearTimeout(debounce.current); // Enter replaces the pending debounced search
    const id = ++remoteReq.current;
    setError(null);
    try {
      const r = await searchFoods(await dbReady, q);
      if (remoteReq.current === id) setRemote({ q, foods: r.remote, offline: r.offline });
    } catch {
      if (remoteReq.current !== id) return;
      setError('Could not search right now.');
      setRemote({ q, foods: [], offline: true });
    }
  }, []);

  useEffect(() => {
    if (!canSearchOnline) return;
    debounce.current = setTimeout(() => void searchOnline(term), 400);
    return () => clearTimeout(debounce.current);
  }, [term, canSearchOnline, searchOnline]);

  const handleAdd = async (grams: number) => {
    if (!target || !picked) return;
    const db = await dbReady;
    // A search result is saved first, so it can be logged and found offline next time.
    const food = 'id' in picked ? picked : await pickRemote(db, userId, picked);
    await logFood(db, userId, target, { food_id: food.id, grams });
    setPicked(null);
    router.dismissTo('/'); // Today, also when a later screen (scan) opened this step
  };

  // Every item of a saved meal goes into this meal at once.
  const handleLogTemplate = async (templateId: string) => {
    if (!target || logging) return;
    setLogging(true);
    setError(null);
    try {
      await logMealTemplate(await dbReady, userId, templateId, target);
      router.dismissTo('/');
    } catch {
      setError('Could not add this saved meal.');
      setLogging(false);
    }
  };

  const online = canSearchOnline ? remote : null; // may be for an older term while the next search runs
  const pending = canSearchOnline && remote?.q !== term;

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
            <Field
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              label="Search foods"
              maxLength={100}
              onChangeText={changeQuery}
              onSubmitEditing={() => canSearchOnline && void searchOnline(term)}
              placeholder="Chicken breast, oats, a brand…"
              returnKeyType="search"
              value={query}
            />

            <View style={styles.links}>
              <Button label="Scan barcode" onPress={() => router.push({ pathname: '/scan', params })} variant="raised" />
              <Button
                label="Create food"
                onPress={() => router.push({ pathname: '/food/new', params: term ? { name: term } : {} })}
                variant="raised"
              />
            </View>

            {error ? <ErrorText>{error}</ErrorText> : null}

            {term === '' && templates.length ? (
              <Tile style={styles.section}>
                <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
                  Saved meals
                </Text>
                <View style={styles.list}>
                  {templates.map((v) => (
                    <MealTemplateRow
                      key={v.template.id}
                      hint={`Add all its items to ${label ?? 'this meal'}`}
                      onPress={() => void handleLogTemplate(v.template.id)}
                      view={v}
                    />
                  ))}
                </View>
              </Tile>
            ) : null}

            {term === '' ? (
              recents === null ? null : recents.length ? (
                <FoodSection foods={recents} onPick={setPicked} title="Recent" />
              ) : (
                <Note>Foods you add show up here. Search for one to start.</Note>
              )
            ) : (
              <>
                {local.length ? <FoodSection foods={local} onPick={setPicked} title="Common and saved" /> : null}
                {pending ? (
                  <View accessibilityLiveRegion="polite" style={styles.loading}>
                    <ActivityIndicator color={colors.inkMuted} />
                    <Text style={[type.small, styles.muted]}>Searching online…</Text>
                  </View>
                ) : null}
                {online?.foods.length ? <FoodSection foods={online.foods} onPick={setPicked} title="Online" /> : null}
                {!canSearchOnline ? (
                  local.length === 0 ? <Note>Type at least 2 letters to search online.</Note> : null
                ) : pending ? null : online?.offline ? (
                  <Note>Can&apos;t reach USDA or Open Food Facts right now, so only your saved and everyday foods are shown.</Note>
                ) : local.length === 0 && online?.foods.length === 0 ? (
                  <Note>{`No foods match “${term}”.`}</Note>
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
            'id' in picked && picked.user_id !== null // the shared everyday foods aren't editable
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
          const from = f.brand ?? (f.source === 'custom' ? null : f.source === 'usda' ? 'USDA' : 'Open Food Facts');
          const detail = [from, `${formatInt(f.protein_100g)} g protein`].filter(Boolean).join(' · ');
          return (
            <Pressable
              key={foodKey(f, i)}
              accessibilityHint="Choose an amount and add it"
              accessibilityLabel={`${f.name}, ${detail}, ${kcal}`}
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
                <Text numberOfLines={1} style={[type.caption, styles.muted]}>
                  {detail}
                </Text>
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
