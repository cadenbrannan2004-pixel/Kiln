import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { adjustRest, DEFAULT_REST, formatRest, type Rest, REST_PRESETS, restLeft, restRatio, startRest } from './rest';
import { colors, layout, radius, space, tabular, type } from './theme';
import { Button, Choices, Ring } from './ui';

// Native only: the web has no local notifications, so it shows the bar's alert and vibrates instead.
// Loaded lazily so the web bundle never runs it (its import alone logs push-token warnings there).
const native = Platform.OS !== 'web';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would load it on web too
const Notifications: typeof import('expo-notifications') = native ? require('expo-notifications') : null!;

if (native) {
  // Shown with sound even while Kiln is open, so a phone set down on the bench still calls you back.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** Schedules the end-of-rest notification; null when permission is denied or anything fails. */
async function schedule(endAt: number): Promise<string | null> {
  try {
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted || endAt <= Date.now()) return null;
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest over', body: 'Time for your next set.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endAt },
    });
  } catch {
    return null;
  }
}

const unschedule = (id: string) => void Notifications.cancelScheduledNotificationAsync(id).catch(() => {});

const PRESET_OPTIONS = REST_PRESETS.map((s) => ({ value: s, label: `${s} s` }));

/** The session's rest timer. Every change of `rest` (start, ±15 s, skip, stop, unmount) replaces its notification. */
export function useRestTimer() {
  const [rest, setRest] = useState<Rest | null>(null);
  const [preset, setPreset] = useState<number>(DEFAULT_REST);
  const [now, setNow] = useState(() => Date.now());

  // Re-render a few times a second while it runs; time left is read from `endAt`, so a throttled or
  // backgrounded tick never drifts. Vibrates once at the end where the browser can.
  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= rest.endAt) {
        clearInterval(id);
        if (!native && typeof navigator !== 'undefined') navigator.vibrate?.([200, 100, 200]);
      }
    }, 250);
    return () => clearInterval(id);
  }, [rest]);

  useEffect(() => {
    if (!native || !rest) return;
    let live = true;
    let id: string | null = null;
    void schedule(rest.endAt).then((x) => {
      if (live) id = x;
      else if (x) unschedule(x);
    });
    return () => {
      live = false;
      if (id) unschedule(id);
    };
  }, [rest]);

  const set = (r: Rest | null) => {
    setNow(Date.now());
    setRest(r);
  };

  return {
    rest,
    now,
    preset,
    /** Starts (or restarts) with the last preset picked. */
    start: () => set(startRest(Date.now(), preset)),
    pick: (seconds: number) => {
      setPreset(seconds);
      set(startRest(Date.now(), seconds));
    },
    adjust: (seconds: number) => rest && set(adjustRest(rest, Date.now(), seconds)),
    stop: () => set(null),
  };
}

export type RestTimerState = ReturnType<typeof useRestTimer>;

/** The floating bar at the foot of the session screen; nothing until the first set is logged. */
export function RestTimer({ timer }: { timer: RestTimerState }) {
  const bottom = useSafeAreaInsets().bottom;
  const { rest, now } = timer;
  if (!rest) return null;
  const left = restLeft(rest, now);
  const done = left === 0;

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(bottom, space.md) }]}>
      <View aria-label="Rest timer" role="region" style={styles.bar}>
        <View style={styles.row}>
          <Ring color={colors.sand} ratio={restRatio(rest, now)} size={44} stroke={4} track={colors.sandDeep} />
          <View style={styles.flex}>
            <Text style={[type.overline, styles.muted]}>{done ? 'Rest over' : 'Rest'}</Text>
            <Text numberOfLines={1} style={[type.title, tabular, styles.ink]}>
              {formatRest(left)}
            </Text>
          </View>
          {/* Nothing to take off at 00:00; dropping it leaves room for Dismiss at 360px. */}
          {done ? null : <Button accessibilityLabel="15 seconds less" label="−15" onPress={() => timer.adjust(-15)} style={styles.step} variant="raised" />}
          <Button accessibilityLabel="15 seconds more" label="+15" onPress={() => timer.adjust(15)} style={styles.step} variant="raised" />
          <Button accessibilityLabel={done ? 'Dismiss rest timer' : 'Skip rest'} label={done ? 'Dismiss' : 'Skip'} onPress={timer.stop} style={styles.skip} />
        </View>
        {done ? (
          <Text accessibilityRole="alert" style={[type.bodyStrong, styles.ink]}>
            Time for your next set.
          </Text>
        ) : null}
        <Choices label="Rest length" onChange={timer.pick} options={PRESET_OPTIONS} value={timer.preset} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.gutter, paddingTop: space.sm, alignItems: 'center', backgroundColor: colors.board },
  bar: {
    width: '100%',
    maxWidth: layout.maxWidth,
    padding: space.md,
    paddingLeft: space.lg,
    gap: space.md,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.tile,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1, minWidth: 0, marginLeft: space.sm },
  step: { minWidth: 44, paddingHorizontal: space.sm },
  skip: { paddingHorizontal: space.sm },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
});
