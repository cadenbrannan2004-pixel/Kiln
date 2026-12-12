import { formatClock, type MealSummary, minuteOfDay } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useUserId } from '../auth';
import { DaySummaryHeader } from '../components/DaySummaryHeader';
import { EntryEditModal } from '../components/EntryEditModal';
import { MealSection } from '../components/MealSection';
import { SaveMealModal } from '../components/SaveMealModal';
import { shiftDate } from '../components/dates';
import { colors } from '../components/theme';
import { deleteLog, loadDay, updateLog, type Day, type DayEntry } from '../data/log';
import { templateFromMeal } from '../data/meals';
import { localDate } from '../data/rows';
import { dbReady } from '../db/client';

const EMPTY_DAY: Day = {
  meals: [],
  total: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  targets: undefined,
  remaining: undefined,
};

export default function TodayScreen() {
  const userId = useUserId();
  const router = useRouter();
  const [date, setDate] = useState(() => localDate(0));
  const [day, setDay] = useState<Day>(EMPTY_DAY);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<DayEntry | null>(null);
  const [savingMeal, setSavingMeal] = useState<MealSummary | null>(null);
  const reqId = useRef(0);

  const refresh = useCallback(async (targetDate: string) => {
    const id = ++reqId.current;
    try {
      const db = await dbReady;
      const loaded = await loadDay(db, targetDate);
      if (reqId.current !== id) return;
      setDay(loaded);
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

  const today = localDate(0);

  const handleChangeDate = (next: string) => {
    setNotice(null);
    setDate(next);
  };

  const handleAdd = (mealId: string) => {
    router.push(`/search?meal=${mealId}`);
  };

  // A new meal is written with its first food, so backing out of search leaves nothing behind.
  const handleStartMeal = () => {
    router.push(`/search?date=${date}&at=${formatClock(minuteOfDay(new Date()))}`);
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

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} style={styles.screen}>
      <View style={styles.container}>
        <DaySummaryHeader
          date={date}
          onNextDay={() => handleChangeDate(shiftDate(date, 1))}
          onOpenTargets={() => router.push('/targets')}
          onPrevDay={() => handleChangeDate(shiftDate(date, -1))}
          onToday={() => handleChangeDate(localDate(0))}
          remaining={day.remaining}
          targets={day.targets}
          today={today}
          total={day.total}
        />

        {notice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notice"
            onPress={() => setNotice(null)}
            style={styles.noticeBanner}
          >
            <Text style={styles.noticeText}>{notice}</Text>
            <Text style={styles.noticeDismiss}>Dismiss</Text>
          </Pressable>
        ) : null}

        {error ? (
          <Text accessibilityRole="alert" style={styles.errorBanner}>
            {error}
          </Text>
        ) : null}

        {day.meals.length === 0 ? <Text style={styles.emptyText}>No meals logged yet.</Text> : null}

        {day.meals.map((summary) => (
          <MealSection
            key={summary.meal.id}
            onAdd={handleAdd}
            onEditEntry={setEditing}
            onSaveAsMeal={setSavingMeal}
            summary={summary}
          />
        ))}

        <Pressable
          accessibilityRole="button"
          onPress={handleStartMeal}
          style={({ pressed }) => [styles.startButton, pressed && styles.pressed]}
        >
          <Text style={styles.startLabel}>+ Start meal</Text>
        </Pressable>
      </View>

      <EntryEditModal
        entry={editing}
        meals={day.meals}
        onClose={() => setEditing(null)}
        onDelete={handleDeleteEntry}
        onSave={handleSaveEntry}
      />

      <SaveMealModal
        meal={savingMeal}
        onClose={() => setSavingMeal(null)}
        onSave={handleSaveAsMeal}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  container: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: 12,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: 10,
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  noticeDismiss: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  emptyText: {
    fontSize: 13,
    color: colors.inkSubtle,
    textAlign: 'center',
    paddingVertical: 8,
  },
  startButton: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  startLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent,
  },
  pressed: {
    opacity: 0.65,
  },
  errorBanner: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 10,
    padding: 12,
  },
});
