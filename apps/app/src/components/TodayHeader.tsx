import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDayHeading, formatKcalShort, parseLocalDate, weekOf, WEEKDAYS } from './dates';
import { colors, radius, space, tabular, type } from './theme';
import { Button, ring, IconButton, type PressState } from './ui';

type Props = {
  date: string;
  today: string;
  /** kcal eaten per date for the visible week; missing dates show a dash. */
  weekKcal: Record<string, number>;
  onChangeDate: (date: string) => void;
  onOpenCalendar: () => void;
  onStartMeal: () => void;
};

/** Large title, the calendar and add buttons, and the Monday-to-Sunday strip. */
export function TodayHeader({ date, today, weekKcal, onChangeDate, onOpenCalendar, onStartMeal }: Props) {
  const { title, subtitle } = formatDayHeading(date, today);
  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" numberOfLines={1} style={[type.largeTitle, styles.ink]}>
            {title}
          </Text>
          <View style={styles.subRow}>
            <Text style={[type.small, styles.muted]}>{subtitle}</Text>
            {date !== today ? (
              <Button accessibilityLabel="Jump to today" label="Today" onPress={() => onChangeDate(today)} style={styles.back} variant="raised" />
            ) : null}
          </View>
        </View>
        <View style={styles.buttons}>
          <IconButton accessibilityLabel="Go to a day" icon="calendar" onPress={onOpenCalendar} />
          <IconButton accessibilityLabel="Start a meal now" icon="plus" onPress={onStartMeal} variant="primary" />
        </View>
      </View>

      <View accessibilityRole="tablist" style={styles.week}>
        {weekOf(date).map((d) => {
          const on = d === date;
          const day = WEEKDAYS[parseLocalDate(d).getDay()];
          const kcal = formatKcalShort(weekKcal[d] ?? 0);
          return (
            <Pressable
              key={d}
              accessibilityLabel={`${day} ${Number(d.slice(8))}${d === today ? ', today' : ''}, ${kcal === '—' ? 'nothing logged' : `${kcal} kcal`}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onChangeDate(d)}
              style={(state) => {
                const s = state as PressState;
                return [styles.day, on && styles.dayOn, !on && (s.pressed || s.hovered) && styles.dayHover, ring(s.focused)];
              }}
            >
              <Text style={[type.caption, on ? styles.onCreamMuted : styles.muted]}>{day}</Text>
              <Text style={[styles.num, on ? styles.onCream : styles.ink, d === today && !on && styles.todayNum]}>
                {Number(d.slice(8))}
              </Text>
              <Text style={[styles.kcal, on ? styles.onCreamMuted : styles.muted]}>{kcal}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg + 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: space.xs, minHeight: 24, marginTop: 2 },
  back: { minHeight: 28, paddingHorizontal: space.md },
  buttons: { flexDirection: 'row', gap: space.sm + 2 },
  week: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingTop: space.sm + 1,
    paddingBottom: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.tile,
    borderWidth: 1,
    borderColor: colors.line,
  },
  dayOn: { backgroundColor: colors.cream, borderColor: colors.cream },
  dayHover: { backgroundColor: colors.raised },
  num: { fontSize: 19, lineHeight: 24, fontWeight: '600', ...tabular },
  todayNum: { color: colors.sand },
  kcal: { fontSize: 10, lineHeight: 13, fontWeight: '500', marginTop: 1, ...tabular },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
