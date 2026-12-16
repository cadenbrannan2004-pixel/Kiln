import { formatClock, gridRange, type MealSummary, minuteOfDay, type UnitPref } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { signOutLocal, useUserId } from '../auth';
import { ConsistencyTracker } from '../components/ConsistencyTracker';
import { DatePickerModal } from '../components/DatePickerModal';
import { DaySummaryHeader } from '../components/DaySummaryHeader';
import { EntryEditModal } from '../components/EntryEditModal';
import { MealSection, NextMealCard } from '../components/MealSection';
import { MealTimeModal } from '../components/MealTimeModal';
import { SaveMealModal } from '../components/SaveMealModal';
import { TabBar } from '../components/TabBar';
import { TodayHeader } from '../components/TodayHeader';
import { WeightCheckIn } from '../components/WeightCheckIn';
import { formatClock12, formatInt, weekOf } from '../components/dates';
import { colors, layout, radius, space, type } from '../components/theme';
import { Button, ErrorText, Sheet } from '../components/ui';
import { onSynced, syncNow, unsyncedChanges, useSyncState } from '../data/autoSync';
import { deleteLog, deleteMeal, loadDay, mealActivityByDay, retimeMeal, updateLog, type Day, type DayEntry } from '../data/log';
import { templateFromMeal } from '../data/meals';
import { localDate, toLocalDate } from '../data/rows';
import type { SyncState } from '../data/sync';
import { listBodyweight, loadProfile, logBodyweight, type WeightTrend, weightTrend } from '../data/targets';
import { dbReady } from '../db/client';

const EMPTY_DAY: Day = {
  meals: [],
  total: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  targets: undefined,
  remaining: undefined,
};

type Timing = { kind: 'next' } | { kind: 'meal'; summary: MealSummary };

function syncedWhen(at: string): string {
  const d = new Date(at);
  return toLocalDate(d) === localDate(0) ? `at ${formatClock12(minuteOfDay(d))}` : `on ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

function syncLabel({ status, lastSyncedAt }: SyncState): string {
  const last = lastSyncedAt ? ` Last synced ${syncedWhen(lastSyncedAt)}.` : '';
  switch (status) {
    case 'syncing':
      return 'Syncing…';
    case 'synced':
      return `Up to date. Synced ${syncedWhen(lastSyncedAt!)}.`;
    case 'offline':
      return `Offline. Changes are kept on this device.${last}`;
    case 'error':
      return `Couldn't sync. Kiln will try again.${last}`;
    default:
      return 'Not synced yet.';
  }
}

export default function TodayScreen() {
  const userId = useUserId();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [date, setDate] = useState(() => localDate(0));
  const [day, setDay] = useState<Day>(EMPTY_DAY);
  const [weekKcal, setWeekKcal] = useState<Record<string, number>>({});
  const [unit, setUnit] = useState<UnitPref>('kg');
  const [trend, setTrend] = useState<WeightTrend | undefined>();
  const [mealDays, setMealDays] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<DayEntry | null>(null);
  const [savingMeal, setSavingMeal] = useState<MealSummary | null>(null);
  const [timing, setTiming] = useState<Timing | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const sync = useSyncState();
  // null: no warning yet; a number: unsynced rows left after one more try (0 = couldn't count them).
  const [signOutWarning, setSignOutWarning] = useState<number | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  // null follows the clock; a number is a time the user picked for the next meal.
  const [pickedMinute, setPickedMinute] = useState<number | null>(null);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const reqId = useRef(0);

  const refresh = useCallback(async (targetDate: string) => {
    const id = ++reqId.current;
    try {
      const db = await dbReady;
      const week = weekOf(targetDate);
      const now = localDate(0);
      const [days, p, weights, activity] = await Promise.all([
        Promise.all(week.map((d) => loadDay(db, d))),
        loadProfile(db),
        listBodyweight(db),
        mealActivityByDay(db, gridRange(now, 'year').from, now),
      ]);
      if (reqId.current !== id) return;
      setMealDays(activity);
      setUnit(p?.unit_pref ?? 'kg');
      setTrend(weightTrend(weights, p ?? { goal: 'maintain', goal_rate_pct: null }, now));
      setDay(days[week.indexOf(targetDate)]!);
      setWeekKcal(Object.fromEntries(week.map((d, i) => [d, days[i]!.total.kcal])));
      setError(null);
    } catch {
      if (reqId.current !== id) return;
      setError('Could not load this day.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh(date);
    }, [date, refresh]),
  );

  // A sync may have pulled edits from another device.
  // A finished sync also clears a stale sign-out warning: the changes it counted may have gone out.
  useEffect(
    () =>
      onSynced(() => {
        setSignOutWarning(null);
        void refresh(date);
      }),
    [date, refresh],
  );

  const closeAccount = () => {
    setAccountOpen(false);
    setSignOutWarning(null);
  };

  // Signing out wipes this device, so unsynced rows get one more push first, and a warning if they still can't go.
  const handleSignOut = async () => {
    if (signOutWarning !== null) return signOutLocal();
    setSigningOut(true);
    try {
      if ((await unsyncedChanges(userId)) > 0) await syncNow();
      const left = await unsyncedChanges(userId);
      if (left === 0) return signOutLocal();
      setSignOutWarning(left);
    } catch {
      setSignOutWarning(0);
    } finally {
      setSigningOut(false);
    }
  };

  const today = localDate(0);
  const nextMinute = pickedMinute ?? minuteOfDay(new Date());
  // The number the next meal will get once it sorts in among the day's meals.
  const nextNumber = day.meals.filter((m) => m.meal.minute_of_day <= nextMinute).length + 1;
  const lastId = day.meals.at(-1)?.meal.id;

  const handleChangeDate = (next: string) => {
    setNotice(null);
    setToggled({});
    setPickedMinute(null);
    setDate(next);
  };

  // The meal is written with its first food, so backing out of search leaves nothing behind.
  const handleStartMeal = () => {
    router.push(`/search?date=${date}&at=${formatClock(nextMinute)}`);
    setPickedMinute(null);
  };

  const handleSaveEntry = async (id: string, patch: { grams: number; meal_id: string }) => {
    const db = await dbReady;
    await updateLog(db, id, patch);
    await refresh(date);
  };

  const handleDeleteEntry = async (id: string) => {
    const db = await dbReady;
    await deleteLog(db, id);
    await refresh(date);
  };

  const handleSaveAsMeal = async (mealId: string, name: string) => {
    const db = await dbReady;
    await templateFromMeal(db, userId, name, mealId);
    setNotice(`Saved "${name}" as a meal template.`);
  };

  const handleRetime = async (mealId: string, minute: number) => {
    const db = await dbReady;
    await retimeMeal(db, mealId, minute);
    await refresh(date);
  };

  const handleLogWeight = async (kg: number) => {
    const db = await dbReady;
    await logBodyweight(db, userId, today, kg);
    await refresh(date);
  };

  const handleDeleteMeal = async (mealId: string) => {
    const db = await dbReady;
    await deleteMeal(db, mealId);
    await refresh(date);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.md, paddingBottom: layout.tabBarSpace + insets.bottom },
        ]}
      >
        <TodayHeader
          date={date}
          onChangeDate={handleChangeDate}
          onOpenCalendar={() => setCalendarOpen(true)}
          onStartMeal={handleStartMeal}
          today={today}
          weekKcal={weekKcal}
        />

        <DaySummaryHeader
          isToday={date === today}
          onOpenTargets={() => router.push('/targets')}
          remaining={day.remaining}
          targets={day.targets}
          total={day.total}
        />

        {notice ? (
          <Pressable
            accessibilityLabel={`${notice} Dismiss`}
            accessibilityRole="button"
            onPress={() => setNotice(null)}
            style={styles.notice}
          >
            <Text style={[type.small, styles.ink, styles.flex]}>{notice}</Text>
            <Text style={[type.small, styles.muted]}>Dismiss</Text>
          </Pressable>
        ) : null}

        {error ? <ErrorText>{error}</ErrorText> : null}

        <View style={styles.meals}>
          <View style={styles.sectionHead}>
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
              Meals
            </Text>
            {day.meals.length ? (
              <Text style={[type.small, styles.muted]}>
                {day.meals.length} · {formatInt(day.total.kcal)} kcal
              </Text>
            ) : null}
          </View>

          {day.meals.map((summary) => (
            <MealSection
              key={summary.meal.id}
              expanded={toggled[summary.meal.id] ?? summary.meal.id === lastId}
              onAdd={(id) => router.push(`/search?meal=${id}`)}
              onEditEntry={setEditing}
              onEditTime={(s) => setTiming({ kind: 'meal', summary: s })}
              onSaveAsMeal={setSavingMeal}
              onToggle={(id) => setToggled((t) => ({ ...t, [id]: !(t[id] ?? id === lastId) }))}
              summary={summary}
            />
          ))}

          <NextMealCard
            minute={nextMinute}
            number={nextNumber}
            onPickTime={() => setTiming({ kind: 'next' })}
            onStart={handleStartMeal}
          />
        </View>

        {date === today ? <WeightCheckIn compact onLog={handleLogWeight} today={today} trend={trend} unit={unit} /> : null}

        <ConsistencyTracker counts={mealDays} label="Meal streak" today={today} />
      </ScrollView>

      <TabBar
        active="food"
        tabs={[
          { key: 'food', label: 'Food', icon: 'food' },
          { key: 'train', label: 'Workouts', icon: 'lift' },
          { key: 'progress', label: 'Progress', icon: 'progress' },
          { key: 'me', label: 'You', icon: 'me', onPress: () => setAccountOpen(true) },
        ]}
      />

      <EntryEditModal
        entry={editing}
        meals={day.meals}
        onClose={() => setEditing(null)}
        onDelete={handleDeleteEntry}
        onSave={handleSaveEntry}
      />

      <SaveMealModal meal={savingMeal} onClose={() => setSavingMeal(null)} onSave={handleSaveAsMeal} />

      {timing?.kind === 'next' ? (
        <MealTimeModal minute={nextMinute} onClose={() => setTiming(null)} onSave={setPickedMinute} title={`Meal ${nextNumber} time`} />
      ) : null}
      {timing?.kind === 'meal' ? (
        <MealTimeModal
          minute={timing.summary.meal.minute_of_day}
          onClose={() => setTiming(null)}
          onDelete={() => handleDeleteMeal(timing.summary.meal.id)}
          onSave={(m) => handleRetime(timing.summary.meal.id, m)}
          title={`Meal ${timing.summary.number} time`}
        />
      ) : null}

      {calendarOpen ? (
        <DatePickerModal date={date} onClose={() => setCalendarOpen(false)} onPick={handleChangeDate} today={today} />
      ) : null}

      {accountOpen ? (
        <Sheet onClose={closeAccount} title="You">
          <View style={styles.account}>
            <View style={styles.syncRow}>
              <View style={styles.flex}>
                <Text style={[type.bodyStrong, styles.ink]}>Cloud sync</Text>
                <Text accessibilityLiveRegion="polite" style={[type.small, styles.muted]}>
                  {syncLabel(sync)}
                </Text>
              </View>
              <Button
                disabled={sync.status === 'syncing'}
                label="Sync now"
                onPress={() => void syncNow()}
                variant="sand"
              />
            </View>
            <Button
              label="Daily targets"
              onPress={() => {
                setAccountOpen(false);
                router.push('/targets');
              }}
              style={styles.accountRow}
              variant="raised"
            />
            <Button
              label="Saved meals"
              onPress={() => {
                setAccountOpen(false);
                router.push('/meals');
              }}
              style={styles.accountRow}
              variant="raised"
            />
            {signOutWarning !== null ? (
              <ErrorText>
                {signOutWarning > 0
                  ? `${formatInt(signOutWarning)} ${signOutWarning === 1 ? "change hasn't" : "changes haven't"} synced yet. Signing out deletes ${signOutWarning === 1 ? 'it' : 'them'} from this device.`
                  : "Kiln couldn't check for unsynced changes. Signing out deletes everything on this device."}
              </ErrorText>
            ) : null}
            <Button
              disabled={signingOut}
              label={signingOut ? 'Syncing…' : signOutWarning !== null ? 'Sign out anyway' : 'Sign out'}
              onPress={() => void handleSignOut()}
              style={styles.accountRow}
              variant="raised"
            />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.board },
  content: {
    paddingHorizontal: layout.gutter,
    width: '100%',
    maxWidth: layout.maxWidth + layout.gutter * 2,
    alignSelf: 'center',
    gap: space.md - 2,
  },
  meals: { gap: space.md - 2, marginTop: space.lg },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    marginBottom: 2,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.raised,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  account: { gap: space.sm },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingBottom: space.md,
    marginBottom: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  accountRow: { justifyContent: 'flex-start' },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
});
