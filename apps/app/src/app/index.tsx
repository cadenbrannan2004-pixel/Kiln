import { dailyTotals, type Slot } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useUserId } from '../auth';
import { DaySummaryHeader } from '../components/DaySummaryHeader';
import { EntryEditModal } from '../components/EntryEditModal';
import { SaveMealModal } from '../components/SaveMealModal';
import { SlotSection } from '../components/SlotSection';
import { shiftDate } from '../components/dates';
import { colors, SLOT_META } from '../components/theme';
import { deleteLog, loadDay, updateLog, type Day, type DayEntry } from '../data/log';
import { templateFromSlot } from '../data/meals';
import { localDate } from '../data/rows';
import { dbReady } from '../db/client';

const EMPTY_DAY: Day = {
  entries: [],
  totals: dailyTotals([], new Map(), ''),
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
  const [savingSlot, setSavingSlot] = useState<Slot | null>(null);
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

  const handleAdd = (slot: Slot) => {
    router.push(`/search?slot=${slot}&date=${date}`);
  };

  const handleSaveEntry = async (id: string, patch: { grams: number; slot: Slot }) => {
    const db = await dbReady;
    await updateLog(db, id, patch);
    await refresh(date);
  };

  const handleDeleteEntry = async (id: string) => {
    const db = await dbReady;
    await deleteLog(db, id);
    await refresh(date);
  };

  const handleSaveAsMeal = async (slot: Slot, name: string) => {
    const db = await dbReady;
    await templateFromSlot(db, userId, name, date, slot);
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
          total={day.totals.total}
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

        {SLOT_META.map(({ key, label }) => (
          <SlotSection
            key={key}
            entries={day.entries.filter((e) => e.log.slot === key)}
            label={label}
            onAdd={handleAdd}
            onEditEntry={setEditing}
            onSaveAsMeal={setSavingSlot}
            slot={key}
            subtotal={day.totals.bySlot[key]}
          />
        ))}
      </View>

      <EntryEditModal
        entry={editing}
        onClose={() => setEditing(null)}
        onDelete={handleDeleteEntry}
        onSave={handleSaveEntry}
      />

      <SaveMealModal
        onClose={() => setSavingSlot(null)}
        onSave={handleSaveAsMeal}
        slot={savingSlot}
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
