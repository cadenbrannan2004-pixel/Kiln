import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space, type } from './theme';
import { ring, Icon, type IconName, type PressState } from './ui';

export type Tab = {
  key: string;
  label: string;
  icon: IconName;
  /** Defaults to the tab's route in TAB_ROUTES; with neither, the tab shows dimmed and disabled. */
  onPress?: () => void;
};

/** Screens reachable from any tab bar, so a screen's tab list needn't wire each one. */
const TAB_ROUTES: Partial<Record<string, Href>> = { train: '/workouts', progress: '/progress' };

/** The floating pill bar. The active tab is a cream pill with its label; others are icons. */
export function TabBar({ tabs, active }: { tabs: Tab[]; active: string }) {
  const bottom = useSafeAreaInsets().bottom;
  const router = useRouter();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(bottom, space.lg) }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {tabs.map((t) => {
          const on = t.key === active;
          const route = TAB_ROUTES[t.key];
          const onPress = t.onPress ?? (route ? () => router.push(route) : undefined);
          const disabled = !on && !onPress;
          return (
            <Pressable
              key={t.key}
              accessibilityLabel={disabled ? `${t.label}, coming later` : t.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: on, disabled }}
              disabled={disabled}
              onPress={on ? undefined : onPress}
              style={(state) => {
                const s = state as PressState;
                return [
                  on ? styles.on : styles.tab,
                  !on && !disabled && (s.pressed || s.hovered) && styles.tabHover,
                  ring(s.focused),
                ];
              }}
            >
              <Icon color={on ? colors.onCream : disabled ? colors.inkFaint : colors.inkMuted} name={t.icon} size={on ? 20 : 22} />
              {on ? <Text style={[type.bodyStrong, styles.onCream]}>{t.label}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space.lg + 2 },
  bar: {
    width: '100%',
    maxWidth: 440,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.board,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  on: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.cream,
  },
  tab: { width: 56, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabHover: { backgroundColor: colors.track },
  onCream: { color: colors.onCream },
});
