import { gridRange, type WorkoutSession } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../../auth';
import { ConsistencyTracker } from '../../components/ConsistencyTracker';
import { TabBar } from '../../components/TabBar';
import { colors, layout, radius, space, tabular, type } from '../../components/theme';
import { Button, ErrorText, ring, Tile, type PressState } from '../../components/ui';
import { localDate } from '../../data/rows';
import {
  getActiveSession,
  listRecentSessions,
  listWorkoutTemplates,
  type SessionSummary,
  startSession,
  type WorkoutTemplateView,
  workoutActivityByDay,
} from '../../data/training';
import { dbReady } from '../../db/client';

type Data = {
  active: WorkoutSession | undefined;
  templates: WorkoutTemplateView[];
  recent: SessionSummary[];
  activity: Record<string, number>;
  today: string;
};

/** Working sets a day: a few, a solid session, a big one. */
const SET_LEVELS = [1, 6, 12] as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function WorkoutsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const userId = useUserId();

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        try {
          const db = await dbReady;
          const today = localDate(0);
          const [active, templates, recent, activity] = await Promise.all([
            getActiveSession(db),
            listWorkoutTemplates(db),
            listRecentSessions(db),
            workoutActivityByDay(db, gridRange(today, 'year').from, today),
          ]);
          setData({ active, templates, recent, activity, today });
          setError(null);
        } catch {
          setError('Could not load your workouts.');
        }
      })();
    }, []),
  );

  const names = new Map(data?.templates.map((v) => [v.template.id, v.template.name]));
  /** Starts a workout (empty, or from a template) and opens it. */
  const start = async (templateId?: string) => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      await startSession(await dbReady, userId, templateId);
      router.push('/workouts/session');
    } catch {
      setError('Could not start a workout.');
    } finally {
      setStarting(false);
    }
  };
  const goFood = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + layout.tabBarSpace }]}
        style={styles.flex}
      >
        <Text accessibilityRole="header" style={[type.largeTitle, styles.ink, styles.title]}>
          Workouts
        </Text>

        {error ? <ErrorText>{error}</ErrorText> : null}

        <Tile cream style={styles.lead}>
          {data?.active ? (
            <>
              <Text style={[type.overline, styles.onCreamMuted]}>In progress</Text>
              <Text aria-level={2} role="heading" style={[type.title, styles.onCream]}>
                Resume workout
              </Text>
              <Text style={[type.small, styles.onCreamMuted]}>
                Started {formatWhen(data.active.started_at)}
                {data.active.template_id && names.get(data.active.template_id) ? ` · ${names.get(data.active.template_id)}` : ''}
              </Text>
              <Button label="Resume" onPress={() => router.push('/workouts/session')} style={styles.leadButton} variant="dark" />
            </>
          ) : (
            <>
              <Text aria-level={2} role="heading" style={[type.title, styles.onCream]}>
                Start empty workout
              </Text>
              <Text style={[type.small, styles.onCreamMuted]}>Add exercises as you go, or start from a template below.</Text>
              <Button disabled={!data || starting} label="Start" onPress={() => void start()} style={styles.leadButton} variant="dark" />
            </>
          )}
        </Tile>

        <View style={styles.sectionHead}>
          <Text aria-level={2} role="heading" style={[type.heading, styles.ink, styles.flex]}>
            Templates
          </Text>
          <Button icon="plus" label="New" onPress={() => router.push('/workouts/template')} variant="raised" />
        </View>

        {data && data.templates.length === 0 ? (
          <Tile style={styles.empty}>
            <Text style={[type.body, styles.soft]}>No templates yet. Make one for each day you repeat, like Push, Pull or Legs.</Text>
          </Tile>
        ) : data ? (
          <Tile style={styles.section}>
            {data.templates.map((v, i) => (
              <View key={v.template.id} style={[styles.row, i === data.templates.length - 1 && styles.last]}>
                <Pressable
                  accessibilityHint="Edit this template"
                  accessibilityLabel={`${v.template.name}, ${plural(v.items.length, 'exercise')}`}
                  accessibilityRole="button"
                  onPress={() => router.push(`/workouts/template?id=${v.template.id}`)}
                  style={(state) => {
                    const s = state as PressState;
                    return [styles.rowMain, (s.pressed || s.hovered) && styles.pressed, ring(s.focused)];
                  }}
                >
                  <Text numberOfLines={2} style={[type.body, styles.ink]}>
                    {v.template.name}
                  </Text>
                  <Text style={[type.caption, tabular, styles.muted]}>{plural(v.items.length, 'exercise')}</Text>
                </Pressable>
                <Button
                  accessibilityHint={data.active ? 'Finish or discard the workout in progress first' : undefined}
                  accessibilityLabel={`Start ${v.template.name}`}
                  disabled={!!data.active || starting}
                  label="Start"
                  onPress={() => void start(v.template.id)}
                  variant="sand"
                />
              </View>
            ))}
          </Tile>
        ) : null}

        {data ? <ConsistencyTracker counts={data.activity} label="Workout streak" thresholds={SET_LEVELS} today={data.today} /> : null}

        {data && data.recent.length > 0 ? (
          <>
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink, styles.sectionHead]}>
              Recent
            </Text>
            <Tile style={styles.section}>
              {data.recent.map((r, i) => (
                <View key={r.session.id} style={[styles.row, styles.rowStatic, i === data.recent.length - 1 && styles.last]}>
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={[type.body, styles.ink]}>
                      {(r.session.template_id && names.get(r.session.template_id)) || 'Workout'}
                    </Text>
                    <Text style={[type.caption, styles.muted]}>{formatWhen(r.session.started_at)}</Text>
                  </View>
                  <Text style={[type.small, tabular, styles.soft]}>
                    {plural(r.exercises, 'exercise')} · {plural(r.sets, 'set')}
                  </Text>
                </View>
              ))}
            </Tile>
          </>
        ) : null}
      </ScrollView>

      <TabBar
        active="train"
        tabs={[
          { key: 'food', label: 'Food', icon: 'food', onPress: goFood },
          { key: 'train', label: 'Workouts', icon: 'lift' },
          { key: 'progress', label: 'Progress', icon: 'progress' },
          { key: 'me', label: 'You', icon: 'me' },
        ]}
      />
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
  title: { marginBottom: space.sm },
  lead: { padding: space.xl - 2, gap: space.xs },
  leadButton: { alignSelf: 'flex-start', marginTop: space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginTop: space.md },
  section: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  empty: { padding: space.xl - 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowStatic: { minHeight: 58, paddingVertical: space.sm },
  rowMain: { flex: 1, minWidth: 0, minHeight: 58, justifyContent: 'center', paddingVertical: space.sm, paddingHorizontal: space.sm, marginLeft: -space.sm, borderRadius: radius.sm, gap: 2 },
  pressed: { backgroundColor: colors.raised },
  last: { borderBottomWidth: 0 },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
