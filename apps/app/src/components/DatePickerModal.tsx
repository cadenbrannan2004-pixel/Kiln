import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MONTHS, monthGrid, parseLocalDate } from './dates';
import { colors, radius, space, tabular, type } from './theme';
import { Button, ring, IconButton, type PressState, Sheet } from './ui';

const HEAD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A month grid for jumping to any day. */
export function DatePickerModal({
  date,
  today,
  onPick,
  onClose,
}: {
  date: string;
  today: string;
  onPick: (date: string) => void;
  onClose: () => void;
}) {
  const start = parseLocalDate(date);
  const [view, setView] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const shift = (d: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + d) / 12), m: (((m + d) % 12) + 12) % 12 }));
  const pick = (d: string) => {
    onPick(d);
    onClose();
  };

  return (
    <Sheet onClose={onClose} title="Go to a day">
      <View style={styles.monthRow}>
        <IconButton accessibilityLabel="Previous month" icon="left" onPress={() => shift(-1)} size={40} />
        <Text accessibilityRole="header" style={[type.bodyStrong, styles.ink]}>
          {MONTHS[view.m]} {view.y}
        </Text>
        <IconButton accessibilityLabel="Next month" icon="right" onPress={() => shift(1)} size={40} />
      </View>

      <View style={styles.grid}>
        <View style={styles.week}>
          {HEAD.map((h, i) => (
            <Text key={i} style={[type.caption, styles.head]}>
              {h}
            </Text>
          ))}
        </View>
        {monthGrid(view.y, view.m).map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((d, i) =>
              d ? (
                <Pressable
                  key={d}
                  accessibilityLabel={`${MONTHS[view.m]} ${Number(d.slice(8))}${d === today ? ', today' : ''}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: d === date }}
                  onPress={() => pick(d)}
                  style={(state) => {
                    const s = state as PressState;
                    return [
                      styles.day,
                      d === date && styles.dayOn,
                      d !== date && (s.pressed || s.hovered) && styles.dayHover,
                      ring(s.focused),
                    ];
                  }}
                >
                  <Text style={[type.small, tabular, d === date ? styles.onCream : d === today ? styles.today : styles.ink]}>
                    {Number(d.slice(8))}
                  </Text>
                </Pressable>
              ) : (
                <View key={`x${i}`} style={styles.day} />
              ),
            )}
          </View>
        ))}
      </View>

      <View style={styles.buttons}>
        <Button label="Cancel" onPress={onClose} />
        <Button label="Today" onPress={() => pick(today)} variant="cream" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { gap: space.xs },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  head: { flex: 1, textAlign: 'center', color: colors.inkMuted },
  day: { flex: 1, aspectRatio: 1, maxHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  dayOn: { backgroundColor: colors.cream },
  dayHover: { backgroundColor: colors.raised },
  today: { color: colors.sand, fontWeight: '700' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs },
  ink: { color: colors.ink },
  onCream: { color: colors.onCream, fontWeight: '700' },
});
