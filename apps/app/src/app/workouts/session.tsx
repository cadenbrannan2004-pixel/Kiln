import {
  type Exercise,
  type ExerciseSessionHistory,
  monthlyOverloadSuggestion,
  type PR,
  type UnitPref,
  weeklyRepChange,
  type WorkoutSet,
} from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserId } from '../../auth';
import { ExercisePicker, titleCase } from '../../components/ExercisePicker';
import { colors, layout, radius, space, tabular, type } from '../../components/theme';
import { Button, Choices, ErrorText, Field, IconButton, ring, Sheet, Tile, type PressState } from '../../components/ui';
import { RestTimer, useRestTimer } from '../../components/RestTimer';
import { parseWeight, showWeight, weightLimit } from '../../components/weight';
import { type Db, localDate } from '../../data/rows';
import { loadProfile } from '../../data/targets';
import {
  deleteSet,
  discardSession,
  exerciseProgressHistory,
  finishSession,
  getActiveSession,
  getSessionDetail,
  logSet,
  previousPerformanceForExercise,
  type SessionBlock,
  type SessionDetail,
  sessionPrs,
  updateSet,
} from '../../data/training';
import { dbReady } from '../../db/client';

type Draft = { kg: string; reps: string; rpe: string; warmup: boolean };
type SetValues = { kg: number; reps: number; rpe: number | null; is_warmup: boolean };
/** Last session's sets (null = first time) and the last 35 days, both finished sessions only. */
type History = { prev: WorkoutSet[] | null; month: ExerciseSessionHistory[] };
type Data = { detail: SessionDetail; unit: UnitPref; prs: PR[]; today: string };
type Summary = { minutes: number; sets: number; exercises: number; prs: { key: string; text: string }[] };

const SET_TYPES = [
  { value: 'work', label: 'Working' },
  { value: 'warmup', label: 'Warm-up' },
] as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
const formatTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const without = <T,>(r: Record<string, T>, key: string) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== key));
const toDraft = (s: WorkoutSet, unit: UnitPref): Draft => ({ kg: showWeight(s.kg, unit), reps: String(s.reps), rpe: s.rpe === null ? '' : String(s.rpe), warmup: s.is_warmup });

/** A new set's prefill: the matching set from last time, else this block's last set, else the template's targets. */
function prefill(block: SessionBlock, prev: WorkoutSet[] | null, unit: UnitPref): Draft {
  const match = prev?.[block.sets.length];
  const src = match ?? block.sets.at(-1);
  if (src) return { ...toDraft(src, unit), rpe: '', warmup: match?.is_warmup ?? false };
  return {
    kg: block.target_kg === null ? '' : showWeight(block.target_kg, unit),
    reps: block.target_reps === null ? '' : String(block.target_reps),
    rpe: '',
    warmup: false,
  };
}

function parseDraft(d: Draft, unit: UnitPref): SetValues | string {
  const kg = parseWeight(d.kg, unit);
  if (kg == null) return `Weight is a number from 0 to ${weightLimit(unit)}.`;
  const reps = d.reps.trim();
  if (!/^\d{1,4}$/.test(reps) || Number(reps) > 1000) return 'Reps is a whole number from 0 to 1000.';
  const rpeText = d.rpe.trim().replace(',', '.');
  const rpe = rpeText === '' ? null : Number(rpeText);
  if (rpe !== null && !(rpe >= 1 && rpe <= 10)) return 'RPE is from 1 to 10, or blank.';
  return { kg, reps: Number(reps), rpe, is_warmup: d.warmup };
}

async function loadHistory(db: Db, sessionId: string, ids: string[]): Promise<Record<string, History>> {
  const entries = await Promise.all(
    ids.map(async (id) => {
      const [prev, month] = await Promise.all([previousPerformanceForExercise(db, id, sessionId), exerciseProgressHistory(db, id)]);
      return [id, { prev: prev?.sets ?? null, month }] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export default function SessionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [history, setHistory] = useState<Record<string, History>>({});
  const loaded = useRef(new Set<string>());
  const [extras, setExtras] = useState<Exercise[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [blockErrors, setBlockErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ set: WorkoutSet; name: string; draft: Draft; error?: string } | null>(null);
  const [sheet, setSheet] = useState<'pick' | 'finish' | 'discard' | null>(null);
  const [notes, setNotes] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rest = useRestTimer();

  const addHistory = useCallback(async (db: Db, sessionId: string, ids: string[]) => {
    const fresh = ids.filter((id) => !loaded.current.has(id));
    for (const id of fresh) loaded.current.add(id);
    if (fresh.length) {
      const h = await loadHistory(db, sessionId, fresh);
      setHistory((x) => ({ ...x, ...h }));
    }
  }, []);

  const refresh = useCallback(async () => {
    const db = await dbReady;
    const active = await getActiveSession(db);
    if (!active) return setMissing(true);
    const [detail, profile, prs] = await Promise.all([getSessionDetail(db, active.id), loadProfile(db), sessionPrs(db, active.id)]);
    setData({ detail, unit: profile?.unit_pref ?? 'kg', prs, today: localDate(0) });
    await addHistory(
      db,
      active.id,
      detail.blocks.map((b) => b.exercise.id),
    );
  }, [addHistory]);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => setError('Could not load this workout.'));
    }, [refresh]),
  );

  /** Runs one write; returns whether it worked. */
  const act = async (fn: (db: Db) => Promise<unknown>, failure: string): Promise<boolean> => {
    if (pending) return false;
    setPending(true);
    setError(null);
    try {
      await fn(await dbReady);
      return true;
    } catch {
      setError(failure);
      return false;
    } finally {
      setPending(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/workouts'));

  if (missing && !summary) {
    return (
      <View style={[styles.screen, styles.content, { paddingTop: insets.top + space.md }]}>
        <Header onBack={goBack} title="Workout" />
        <Tile style={styles.empty}>
          <Text style={[type.body, styles.soft]}>No workout in progress. Start one from Workouts.</Text>
        </Tile>
        <Button label="Back to workouts" onPress={() => router.replace('/workouts')} style={styles.start} variant="raised" />
      </View>
    );
  }

  const unit = data?.unit ?? 'kg';
  const detail = data?.detail;
  const blocks: SessionBlock[] = detail
    ? [
        ...detail.blocks,
        ...extras
          .filter((e) => !detail.blocks.some((b) => b.exercise.id === e.id))
          .map((exercise) => ({ exercise, target_sets: null, target_reps: null, target_kg: null, sets: [] })),
      ]
    : [];
  const setCount = blocks.reduce((n, b) => n + b.sets.length, 0);
  const exerciseCount = blocks.filter((b) => b.sets.length > 0).length;
  const prsBySet = new Map<string, PR[]>();
  for (const pr of data?.prs ?? []) prsBySet.set(pr.set_id, [...(prsBySet.get(pr.set_id) ?? []), pr]);
  const title = detail?.template?.template.name ?? 'Workout';

  const handleLog = (block: SessionBlock, draft: Draft) => {
    const id = block.exercise.id;
    const parsed = parseDraft(draft, unit);
    if (typeof parsed === 'string') return setBlockErrors((e) => ({ ...e, [id]: parsed }));
    setBlockErrors((e) => without(e, id));
    void act(async (db) => {
      await logSet(db, userId, { session_id: detail!.session.id, exercise_id: id, ...parsed });
      setDrafts((d) => without(d, id)); // the next set prefills again
      rest.start(); // a new set restarts the rest with the last preset
      await refresh();
    }, 'Could not log this set.');
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    const parsed = parseDraft(editing.draft, unit);
    if (typeof parsed === 'string') return setEditing({ ...editing, error: parsed });
    void act(async (db) => {
      await updateSet(db, userId, editing.set.id, parsed);
      setEditing(null);
      await refresh();
    }, 'Could not save this set.');
  };

  const handleDeleteSet = () => {
    if (!editing) return;
    void act(async (db) => {
      await deleteSet(db, userId, editing.set.id);
      setEditing(null);
      await refresh();
    }, 'Could not delete this set.');
  };

  const handleFinish = () => {
    if (!detail) return;
    void act(async (db) => {
      const prs = await sessionPrs(db, detail.session.id);
      const done = await finishSession(db, userId, detail.session.id, notes);
      rest.stop();
      const names = new Map(blocks.map((b) => [b.exercise.id, b.exercise.name]));
      setSummary({
        minutes: Math.max(1, Math.round((Date.parse(done.ended_at ?? done.started_at) - Date.parse(done.started_at)) / 60_000)),
        sets: setCount,
        exercises: exerciseCount,
        prs: prs.map((p) => ({
          key: `${p.set_id}-${p.kind}`,
          text: `${names.get(p.exercise_id) ?? 'Exercise'} · ${p.kind === 'weight' ? 'weight' : 'e1RM'} ${showWeight(p.value, unit)} ${unit} (was ${showWeight(p.previous, unit)})`,
        })),
      });
      setSheet(null);
    }, 'Could not finish this workout.');
  };

  const handleDiscard = () => {
    if (!detail) return;
    void act(async (db) => {
      await discardSession(db, userId, detail.session.id);
      rest.stop();
      router.replace('/workouts');
    }, 'Could not discard this workout.');
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxxl }]}
        keyboardShouldPersistTaps="handled"
        style={styles.flex}
      >
        <Header onBack={goBack} title={title} />

        {error ? <ErrorText>{error}</ErrorText> : null}

        {detail ? (
          <>
            <Tile cream style={styles.lead}>
              <Text style={[type.overline, styles.onCreamMuted]}>In progress</Text>
              <Text style={[type.stat, styles.onCream]}>
                {plural(exerciseCount, 'exercise')} · {plural(setCount, 'set')}
              </Text>
              <Text style={[type.small, tabular, styles.onCreamMuted]}>Started {formatTime(detail.session.started_at)}</Text>
              <View style={styles.leadButtons}>
                <Button disabled={pending} label="Finish" onPress={() => setSheet('finish')} variant="dark" />
                <Button disabled={pending} label="Discard" onPress={() => setSheet('discard')} variant="quietOnCream" />
              </View>
            </Tile>

            {blocks.length === 0 ? (
              <Tile style={styles.empty}>
                <Text style={[type.body, styles.soft]}>No exercises yet. Add the first one below.</Text>
              </Tile>
            ) : null}

            {blocks.map((block) => {
              const id = block.exercise.id;
              const h = history[id];
              const draft = drafts[id] ?? prefill(block, h?.prev ?? null, unit);
              return (
                <ExerciseBlock
                  key={id}
                  block={block}
                  draft={draft}
                  error={blockErrors[id]}
                  history={h}
                  onDraft={(patch) => setDrafts((d) => ({ ...d, [id]: { ...draft, ...patch } }))}
                  onEdit={(set) => setEditing({ set, name: block.exercise.name, draft: toDraft(set, unit) })}
                  onLog={() => handleLog(block, draft)}
                  pending={pending}
                  prsBySet={prsBySet}
                  today={data.today}
                  unit={unit}
                />
              );
            })}

            <Button disabled={pending} icon="plus" label="Add exercise" onPress={() => setSheet('pick')} style={styles.start} variant="raised" />
          </>
        ) : null}
      </ScrollView>

      <RestTimer timer={rest} />

      {sheet === 'pick' ? (
        <ExercisePicker
          onClose={() => setSheet(null)}
          onPick={(exercise) => {
            setExtras((xs) => (xs.some((x) => x.id === exercise.id) ? xs : [...xs, exercise]));
            setSheet(null);
            if (detail) dbReady.then((db) => addHistory(db, detail.session.id, [exercise.id])).catch(() => setError('Could not load its history.'));
          }}
          userId={userId}
        />
      ) : null}

      {editing ? (
        <Sheet
          closeDisabled={pending}
          onClose={() => setEditing(null)}
          subtitle={editing.name}
          title={`Edit ${editing.set.is_warmup ? 'warm-up' : 'set'}`}
        >
          <SetFields draft={editing.draft} editable={!pending} onChange={(patch) => setEditing({ ...editing, draft: { ...editing.draft, ...patch } })} unit={unit} />
          {editing.error ? <ErrorText>{editing.error}</ErrorText> : null}
          <View style={styles.buttons}>
            <Button disabled={pending} label="Delete" onPress={handleDeleteSet} style={styles.push} />
            <Button disabled={pending} label="Cancel" onPress={() => setEditing(null)} />
            <Button disabled={pending} label="Save" onPress={handleSaveEdit} variant="cream" />
          </View>
        </Sheet>
      ) : null}

      {sheet === 'finish' ? (
        <Sheet closeDisabled={pending} onClose={() => setSheet(null)} subtitle={`${plural(exerciseCount, 'exercise')} · ${plural(setCount, 'set')}`} title="Finish workout?">
          <Field
            editable={!pending}
            label="Notes (optional)"
            maxLength={5000}
            multiline
            onChangeText={setNotes}
            placeholder="How did it go?"
            style={styles.notes}
            value={notes}
          />
          <View style={styles.buttons}>
            <Button disabled={pending} label="Cancel" onPress={() => setSheet(null)} style={styles.push} />
            <Button disabled={pending} label={pending ? 'Saving…' : 'Finish'} onPress={handleFinish} variant="cream" />
          </View>
        </Sheet>
      ) : null}

      {sheet === 'discard' ? (
        <Sheet
          closeDisabled={pending}
          onClose={() => setSheet(null)}
          subtitle={setCount ? `Its ${plural(setCount, 'set')} will be deleted.` : 'Nothing has been logged yet.'}
          title="Discard this workout?"
        >
          <View style={styles.buttons}>
            <Button disabled={pending} label="Keep going" onPress={() => setSheet(null)} style={styles.push} />
            <Button disabled={pending} label="Discard" onPress={handleDiscard} variant="primary" />
          </View>
        </Sheet>
      ) : null}

      {summary ? (
        <Sheet
          onClose={() => router.replace('/workouts')}
          subtitle={`${plural(summary.minutes, 'min')} · ${plural(summary.exercises, 'exercise')} · ${plural(summary.sets, 'set')}`}
          title="Workout saved"
        >
          <View style={styles.summary}>
            <Text style={[type.overline, styles.muted]}>{summary.prs.length ? plural(summary.prs.length, 'new PR') : 'Personal records'}</Text>
            {summary.prs.length ? (
              summary.prs.map((p) => (
                <View key={p.key} style={styles.summaryRow}>
                  <Badge label="PR" />
                  <Text style={[type.body, tabular, styles.ink, styles.flex]}>{p.text}</Text>
                </View>
              ))
            ) : (
              <Text style={[type.body, styles.soft]}>No new PRs this time.</Text>
            )}
          </View>
          <View style={styles.buttons}>
            <Button label="Done" onPress={() => router.replace('/workouts')} style={styles.pushLeft} variant="cream" />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <IconButton accessibilityLabel="Back to workouts" icon="left" onPress={onBack} />
      <Text accessibilityRole="header" numberOfLines={2} style={[type.largeTitle, styles.ink, styles.flex]}>
        {title}
      </Text>
    </View>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={[type.caption, styles.badgeText]}>{label}</Text>
    </View>
  );
}

function SetFields({ draft, unit, editable, onChange }: { draft: Draft; unit: UnitPref; editable: boolean; onChange: (patch: Partial<Draft>) => void }) {
  return (
    <>
      <View style={styles.fields}>
        <View style={styles.flex}>
          <Field editable={editable} inputMode="decimal" label={`Weight (${unit})`} maxLength={7} onChangeText={(kg) => onChange({ kg })} placeholder="0" value={draft.kg} />
        </View>
        <View style={styles.flex}>
          <Field editable={editable} inputMode="numeric" label="Reps" maxLength={4} onChangeText={(reps) => onChange({ reps })} placeholder="0" value={draft.reps} />
        </View>
        <View style={styles.flex}>
          <Field editable={editable} inputMode="decimal" label="RPE" maxLength={4} onChangeText={(rpe) => onChange({ rpe })} placeholder="—" value={draft.rpe} />
        </View>
      </View>
      <Choices disabled={!editable} label="Set type" onChange={(v) => onChange({ warmup: v === 'warmup' })} options={SET_TYPES} value={draft.warmup ? 'warmup' : 'work'} />
    </>
  );
}

function ExerciseBlock({
  block,
  history,
  draft,
  unit,
  today,
  prsBySet,
  pending,
  error,
  onDraft,
  onLog,
  onEdit,
}: {
  block: SessionBlock;
  history: History | undefined;
  draft: Draft;
  unit: UnitPref;
  today: string;
  prsBySet: Map<string, PR[]>;
  pending: boolean;
  error: string | undefined;
  onDraft: (patch: Partial<Draft>) => void;
  onLog: () => void;
  onEdit: (set: WorkoutSet) => void;
}) {
  const { exercise, sets } = block;
  const w = (kg: number) => showWeight(kg, unit);
  const lastWork = history?.prev?.filter((s) => !s.is_warmup) ?? [];
  const last = history
    ? lastWork.length
      ? `Last: ${lastWork.map((s, i) => `${w(s.kg)}${i === 0 ? ` ${unit}` : ''} × ${s.reps}`).join(', ')}`
      : 'First time: no history yet'
    : null;

  // Core does every number below: the current sets count as today's session for the week-to-week view.
  const reps = history ? weeklyRepChange([...history.month, { date: today, sets }], today) : undefined;
  // Before today's first working set, the latest session is last time's: say so.
  const live = reps?.latest.date === today;
  const vs = reps?.previous?.basis === 'week' ? (live ? 'last wk' : 'the wk before') : live ? 'last time' : 'the time before';
  const repLine =
    reps?.delta == null
      ? null
      : titleCase(`${live ? '' : 'last time '}${reps.delta === 0 ? `same reps as ${vs}` : `${signed(reps.delta)} ${reps.delta === 1 || reps.delta === -1 ? 'rep' : 'reps'} vs ${vs}`}`);
  const weeks = reps && reps.weeks.filter((x) => x !== null).length > 1 ? `4 wks: ${reps.weeks.map((x) => x ?? '–').join(' · ')} reps` : null;
  const overload = history ? monthlyOverloadSuggestion(history.month, { today, targetReps: block.target_reps, equipment: exercise.equipment, unit }) : undefined;

  const target = [block.target_sets && `${block.target_sets} sets`, block.target_reps && `${block.target_reps} reps`, block.target_kg !== null && `from ${w(block.target_kg)} ${unit}`]
    .filter(Boolean)
    .join(' · ');
  let workNo = 0;

  return (
    <Tile style={styles.block}>
      <View>
        <Text aria-level={2} numberOfLines={2} role="heading" style={[type.heading, styles.ink]}>
          {exercise.name}
        </Text>
        <Text style={[type.caption, styles.muted]}>
          {titleCase(exercise.primary_muscle)}
          {target ? ` · Target ${target}` : ''}
        </Text>
      </View>

      {last || repLine || weeks ? (
        <View style={styles.history}>
          {last ? <Text style={[type.small, tabular, styles.soft]}>{last}</Text> : null}
          {repLine || weeks ? (
            <Text style={[type.small, tabular, styles.muted]}>
              {repLine ? <Text style={styles.sandText}>{repLine}</Text> : null}
              {repLine && weeks ? ' · ' : ''}
              {weeks}
            </Text>
          ) : null}
        </View>
      ) : null}

      {overload ? (
        <View style={styles.overload}>
          <View style={styles.flex}>
            <Text style={[type.overline, styles.muted]}>{overload.action === 'increase' ? 'Progress' : 'Hold'}</Text>
            <Text style={[type.small, tabular, styles.ink]}>
              {overload.action === 'hold'
                ? `Stay at ${w(overload.currentKg)} ${unit} · ${overload.reason}`
                : overload.deltaReps
                  ? `Try one more rep · ${overload.reason}`
                  : `Try ${w(overload.suggestedKg)} ${unit} (+${w(overload.deltaKg)}) · ${overload.reason}`}
            </Text>
          </View>
          {overload.action === 'increase' && overload.deltaKg > 0 ? (
            <Button
              accessibilityLabel={`Use ${w(overload.suggestedKg)} ${unit} for the next set`}
              disabled={pending}
              label="Use"
              onPress={() => onDraft({ kg: w(overload.suggestedKg) })}
              variant="sand"
            />
          ) : null}
        </View>
      ) : null}

      {sets.length ? (
        <View>
          {sets.map((s) => {
            const prs = prsBySet.get(s.id) ?? [];
            const label = s.is_warmup ? 'W' : String(++workNo);
            const prText = prs.map((p) => (p.kind === 'weight' ? 'Weight PR' : 'e1RM PR'));
            return (
              <Pressable
                key={s.id}
                accessibilityHint="Edit or delete this set"
                accessibilityLabel={[
                  s.is_warmup ? 'Warm-up' : `Set ${label}`,
                  `${w(s.kg)} ${unit} × ${s.reps}`,
                  s.rpe !== null ? `RPE ${s.rpe}` : null,
                  ...prText,
                ]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityRole="button"
                disabled={pending}
                onPress={() => onEdit(s)}
                style={(state) => {
                  const p = state as PressState;
                  return [styles.setRow, (p.pressed || p.hovered) && styles.pressed, ring(p.focused)];
                }}
              >
                <Text style={[type.small, tabular, styles.muted, styles.setNo]}>{label}</Text>
                <Text style={[type.bodyStrong, tabular, s.is_warmup ? styles.soft : styles.ink, styles.flex]}>
                  {w(s.kg)} {unit} × {s.reps}
                  {s.rpe !== null ? <Text style={[type.small, styles.muted]}>{`  RPE ${s.rpe}`}</Text> : null}
                  {s.is_warmup ? <Text style={[type.small, styles.muted]}>{'  warm-up'}</Text> : null}
                </Text>
                {prText.map((t) => (
                  <Badge key={t} label={t} />
                ))}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.newSet}>
        <Text style={[type.overline, styles.muted]}>{sets.length ? 'Next set' : 'First set'}</Text>
        <SetFields draft={draft} editable={!pending} onChange={onDraft} unit={unit} />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button accessibilityLabel={`Log set for ${exercise.name}`} disabled={pending} icon="plus" label="Log set" onPress={onLog} style={styles.start} variant="sand" />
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
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  lead: { padding: space.xl - 2, gap: space.xs },
  leadButtons: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.md },
  empty: { padding: space.xl - 2 },
  block: { padding: space.lg, gap: space.md },
  history: { gap: 2 },
  overload: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    paddingLeft: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.raised,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.sm,
    marginHorizontal: -space.sm,
    borderRadius: radius.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  setNo: { width: 20 },
  pressed: { backgroundColor: colors.raised },
  badge: { borderRadius: radius.pill, backgroundColor: colors.sandDeep, paddingHorizontal: space.sm, paddingVertical: 2 },
  badgeText: { color: colors.cream },
  newSet: { gap: space.md, paddingTop: space.xs },
  fields: { flexDirection: 'row', gap: space.sm },
  notes: { minHeight: 96, paddingTop: space.md, textAlignVertical: 'top' },
  summary: { gap: space.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  push: { marginRight: 'auto' },
  pushLeft: { marginLeft: 'auto' },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  sandText: { color: colors.sand },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
