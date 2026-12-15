import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, radius, space, type } from './theme';

// react-native-web also reports `focused` and `hovered`; native only `pressed`.
export type PressState = PressableStateCallbackType & { focused?: boolean; hovered?: boolean };

// Dark | cream | dark: the outline paints over a 6px board shadow, so the ring separates
// from any fill (cream or dark) on any surface (board, tile or the cream card).
export const focusRing: ViewStyle = {
  boxShadow: `0 0 0 6px ${colors.board}`,
  outlineColor: colors.accent,
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineOffset: 2,
};

// The ring is for keyboard users: a mouse or touch press focuses too on web, so track which came last.
let keyboard = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => (keyboard = true), true);
  document.addEventListener('pointerdown', () => (keyboard = false), true);
}

/** The focus ring, only when focus came from the keyboard. */
export const ring = (focused: boolean | undefined) => (focused && keyboard ? focusRing : null);

// ─── Icons ──────────────────────────────────────────────────────────────────

const ICONS = {
  plus: 'M12 5v14M5 12h14',
  calendar: 'M8 3v4M16 3v4M3.5 10h17',
  food: 'M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 7v3H17',
  lift: 'M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12',
  progress: 'M5 20v-6M12 20V5M19 20v-9',
  me: 'M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5',
  clock: 'M12 7.5V12l3 2',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  up: 'M6 14.5l6-6 6 6',
  down: 'M6 9.5l6 6 6-6',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
} as const;

export type IconName = keyof typeof ICONS;

/** Stroke icons on a 24 grid. */
export function Icon({ name, size = 20, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg fill="none" height={size} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} viewBox="0 0 24 24" width={size}>
      {name === 'calendar' ? <Rect height={15} rx={3} width={17} x={3.5} y={5} /> : null}
      {name === 'me' ? <Circle cx={12} cy={8.5} r={3.8} /> : null}
      {name === 'clock' ? <Circle cx={12} cy={12} r={8.5} /> : null}
      <Path d={ICONS[name]} strokeWidth={name === 'plus' ? 2.2 : 1.9} />
    </Svg>
  );
}

// ─── Ring ───────────────────────────────────────────────────────────────────

/** A solid progress ring; `ratio` is clamped to 0–1. */
export function Ring({
  ratio,
  size,
  stroke,
  color,
  track,
  children,
}: {
  ratio: number;
  size: number;
  stroke: number;
  color: string;
  track: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = Math.min(1, Math.max(0, ratio)) * c;
  return (
    <View style={{ width: size, height: size }}>
      <Svg height={size} width={size}>
        <Circle cx={size / 2} cy={size / 2} fill="none" r={r} stroke={track} strokeWidth={stroke} />
        {filled > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={r}
            stroke={color}
            strokeDasharray={`${filled} ${c}`}
            strokeLinecap="round"
            strokeWidth={stroke}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children ? <View style={styles.ringCenter}>{children}</View> : null}
    </View>
  );
}

// ─── Buttons ────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'cream' | 'dark' | 'sand' | 'raised' | 'quiet' | 'quietOnCream' | 'outlineOnCream';

const VARIANT: Record<Variant, { box: ViewStyle; label: string; pressed: ViewStyle }> = {
  primary: { box: { backgroundColor: colors.accent }, label: colors.onAccent, pressed: { opacity: 0.85 } },
  cream: { box: { backgroundColor: colors.cream }, label: colors.onCream, pressed: { opacity: 0.88 } },
  dark: { box: { backgroundColor: colors.onCream }, label: colors.cream, pressed: { opacity: 0.85 } },
  sand: { box: { backgroundColor: colors.sandDeep }, label: colors.cream, pressed: { opacity: 0.8 } },
  raised: { box: { backgroundColor: colors.raised }, label: colors.ink, pressed: { backgroundColor: colors.track } },
  quiet: { box: { paddingHorizontal: space.md }, label: colors.inkMuted, pressed: { backgroundColor: colors.raised } },
  quietOnCream: { box: { paddingHorizontal: space.md }, label: colors.onCreamMuted, pressed: { backgroundColor: colors.creamTrack } },
  outlineOnCream: {
    box: { borderWidth: 1.5, borderColor: colors.creamEdge, paddingHorizontal: space.lg },
    label: colors.onCream,
    pressed: { backgroundColor: colors.creamTrack },
  },
};

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  variant?: Variant;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

/** Pill button. `cream` leads on dark, `dark` leads on cream, `sand` sits inside dark tiles; `primary` (accent) is rare. */
export function Button({ label, variant = 'quiet', icon, style, disabled, ...rest }: ButtonProps) {
  const v = VARIANT[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={(state) => {
        const s = state as PressState;
        return [
          styles.pill,
          v.box,
          (s.pressed || s.hovered) && !disabled && v.pressed,
          disabled && styles.disabled,
          ring(s.focused),
          style,
        ];
      }}
    >
      {icon ? <Icon color={v.label} name={icon} size={16} /> : null}
      <Text numberOfLines={1} style={[type.bodyStrong, { color: v.label }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Round 44pt icon button. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'raised',
  size = 44,
  disabled,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: 'raised' | 'primary';
  size?: number;
  disabled?: boolean;
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={(state) => {
        const s = state as PressState;
        return [
          styles.round,
          { width: size, height: size, backgroundColor: primary ? colors.accent : colors.raised },
          (s.pressed || s.hovered) && !disabled && (primary ? styles.dim : { backgroundColor: colors.track }),
          disabled && styles.disabled,
          ring(s.focused),
        ];
      }}
    >
      <Icon color={primary ? colors.onAccent : colors.ink} name={icon} size={size > 40 ? 20 : 16} />
    </Pressable>
  );
}

// ─── Surfaces ───────────────────────────────────────────────────────────────

export function Tile({ style, children, cream }: { style?: StyleProp<ViewStyle>; children: ReactNode; cream?: boolean }) {
  return <View style={[styles.tile, cream && styles.cream, style]}>{children}</View>;
}

type FieldProps = TextInputProps & { label: string; invalid?: boolean; hint?: string; error?: string };

/** Text field; `error` replaces the hint and turns the border to the accent. */
export function Field({ label, invalid, hint, error, style, onFocus, onBlur, ...rest }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[type.caption, styles.muted]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        cursorColor={colors.accent}
        placeholderTextColor={colors.inkMuted}
        selectionColor={colors.accent}
        {...rest}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        style={[type.body, styles.input, (focused || invalid || !!error) && styles.inputActive, style]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={[type.caption, styles.error]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[type.caption, styles.muted]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Single-choice chips (a radio group); the selected one is cream. */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[type.caption, styles.muted]}>{label}</Text>
      <View accessibilityLabel={label} accessibilityRole="radiogroup" style={styles.choices}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              aria-checked={on}
              aria-disabled={disabled}
              disabled={disabled}
              onPress={() => onChange(o.value)}
              style={(state) => {
                const s = state as PressState;
                return [styles.choice, on && styles.cream, !on && (s.pressed || s.hovered) && styles.choiceHover, ring(s.focused)];
              }}
            >
              <Text style={[type.small, on ? styles.choiceTextOn : styles.soft]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Bottom sheet on phones; a centred panel once the window is wide. */
export function Sheet({
  title,
  subtitle,
  onClose,
  closeDisabled,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
}) {
  const wide = useWindowDimensions().width >= 600;
  return (
    <Modal animationType="fade" onRequestClose={closeDisabled ? undefined : onClose} transparent visible>
      {/* iOS lifts the sheet above the keyboard; Android's window already resizes for it. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, wide && styles.backdropWide]}
      >
        {/* Tap-outside to close. The web modal focuses it on open; it draws no ring (Escape also closes). */}
        <Pressable
          accessibilityLabel="Close"
          focusable={false}
          onPress={closeDisabled ? undefined : onClose}
          style={[StyleSheet.absoluteFill, styles.noRing]}
        />
        <View accessibilityViewIsModal style={[styles.sheet, wide && styles.sheetWide]}>
          <View style={styles.sheetHead}>
            <Text numberOfLines={2} style={[type.title, styles.ink]}>
              {title}
            </Text>
            {subtitle ? <Text style={[type.small, styles.muted]}>{subtitle}</Text> : null}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ErrorText({ children }: { children: string }) {
  return (
    <Text accessibilityRole="alert" style={[type.small, styles.error]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44,
    paddingHorizontal: space.lg + 2,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  disabled: { opacity: 0.5 },
  dim: { opacity: 0.85 },
  round: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  tile: {
    backgroundColor: colors.tile,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cream: { backgroundColor: colors.cream, borderColor: colors.cream },
  field: { gap: space.sm },
  input: {
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.board,
    color: colors.ink,
    // The accent border is the focus state; drop the browser's own ring.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  inputActive: { borderColor: colors.accent },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    minHeight: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceHover: { backgroundColor: colors.track },
  choiceTextOn: { color: colors.onCream, fontWeight: '600' },
  soft: { color: colors.inkSoft },
  backdrop: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.tile,
    borderTopLeftRadius: radius.tile,
    borderTopRightRadius: radius.tile,
    padding: space.xl,
    paddingBottom: space.xxl,
    gap: space.xl,
  },
  noRing: { outlineStyle: 'solid', outlineWidth: 0 },
  backdropWide: { justifyContent: 'center', padding: space.xl },
  sheetWide: { borderRadius: radius.tile, paddingBottom: space.xl },
  sheetHead: { gap: space.xs },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  error: { color: colors.accent },
});
