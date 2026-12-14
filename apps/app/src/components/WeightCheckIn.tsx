import { bodyweightSchema, kgToLb, lbToKg, type UnitPref } from '@kiln/core';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { WeightTrend } from '../data/targets';
import { formatDayHeading } from './dates';
import { colors, space, tabular, type } from './theme';
import { Button, Field, Tile } from './ui';

/** "80.4 kg" / "177.2 lb"; `signed` adds + or − (a −0.0 reads as 0). */
export function formatWeight(kg: number, unit: UnitPref, signed = false): string {
  const n = Math.round((unit === 'lb' ? kgToLb(kg) : kg) * 10) / 10 || 0;
  const sign = signed && n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n)} ${unit}`;
}

/**
 * Optional weigh-in: never required, never a modal. `compact` (Today) hides the input once today is logged.
 * `onLog` gets kg; it should reload the trend.
 */
export function WeightCheckIn({
  unit,
  today,
  trend,
  onLog,
  compact,
}: {
  unit: UnitPref;
  today: string;
  trend: WeightTrend | undefined;
  onLog: (kg: number) => Promise<void>;
  compact?: boolean;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  const loggedToday = trend?.latest.date === today;
  const summary = trend
    ? `${formatWeight(trend.latest.kg, unit)} ${loggedToday ? 'today' : formatDayHeading(trend.latest.date, today).title.toLowerCase()} · 7-day avg ${formatWeight(trend.avgKg, unit)}`
    : 'Optional. Log it now and then to see your trend.';

  const handleLog = async () => {
    if (pending) return;
    const n = text.trim() === '' ? NaN : Number(text.trim());
    const kg = unit === 'lb' ? lbToKg(n) : n;
    if (!bodyweightSchema.shape.kg.safeParse(kg).success) {
      setError(unit === 'lb' ? 'Enter a weight in lb, up to 1,543.' : 'Enter a weight in kg, up to 700.');
      return;
    }
    setPending(true);
    try {
      await onLog(kg);
      setText('');
      setError(undefined);
    } catch {
      setError('Could not save your weight.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Tile style={styles.tile}>
      <View style={styles.head}>
        <Text style={[type.bodyStrong, styles.ink]}>{compact ? 'Weight' : "Today's weight"}</Text>
        <Text style={[type.small, styles.muted, tabular, styles.flex]}>{summary}</Text>
      </View>
      {compact && loggedToday ? null : (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Field
              editable={!pending}
              error={error}
              keyboardType="decimal-pad"
              label={`Weight (${unit})`}
              onChangeText={(v) => {
                setText(v);
                setError(undefined);
              }}
              onSubmitEditing={() => void handleLog()}
              placeholder={trend ? String(Math.round((unit === 'lb' ? kgToLb(trend.latest.kg) : trend.latest.kg) * 10) / 10) : undefined}
              returnKeyType="done"
              value={text}
            />
          </View>
          <Button disabled={pending} label={pending ? 'Saving…' : 'Log'} onPress={() => void handleLog()} style={styles.log} variant="raised" />
        </View>
      )}
    </Tile>
  );
}

const styles = StyleSheet.create({
  tile: { gap: space.md, padding: space.xl - 2 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.md, rowGap: space.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  // Lines the pill up with the input, below the field's label.
  log: { marginTop: type.caption.lineHeight + space.xs },
  flex: { flexGrow: 1, flexShrink: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
});
