import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { setNewAccount } from '../auth';
import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, ErrorText, Field, Icon, type IconName, Tile } from '../components/ui';
import { supabase } from '../db/supabase';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOLDOWN_SECONDS = 60;

type Step = 'welcome' | 'email' | 'code';
type Mode = 'login' | 'signup';
type AuthError = { status?: number; code?: string };

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'food', text: 'Search foods or scan a barcode to log a meal.' },
  { icon: 'progress', text: 'Daily calorie and macro targets, at a glance.' },
  { icon: 'lift', text: 'Training logs with your personal records.' },
  { icon: 'calendar', text: 'Works offline and syncs across phone and desktop.' },
];

const COPY = {
  login: {
    title: 'Log in to Kiln',
    lead: 'Welcome back. Enter the email you use for Kiln and we\'ll send a 6-digit code.',
    send: 'Send log-in code',
    verify: 'Log in',
    switchLabel: 'New to Kiln? Create an account',
  },
  signup: {
    title: 'Create your Kiln account',
    lead: 'Start a brand-new account. Enter your email and we\'ll send a 6-digit code to confirm it. No password needed.',
    send: 'Create account',
    verify: 'Confirm and create account',
    switchLabel: 'Already have an account? Log in',
  },
} as const;

const SEND_FAILED = "Couldn't send a code to that email.";

/** GoTrue's answer when `shouldCreateUser: false` meets an email with no account. */
const noAccount = (error: AuthError) => error.code === 'otp_disabled';

function sendError(error: AuthError): string {
  if (error.status === 429) return 'Please wait a minute before requesting another code.';
  if (error.code === 'signup_disabled') return "New accounts can't be created right now.";
  return SEND_FAILED;
}

export default function SignInScreen() {
  const [step, setStep] = useState<Step>('welcome');
  const [mode, setMode] = useState<Mode>('login');
  const [emailInput, setEmailInput] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const verifyingRef = useRef(false);
  const copy = COPY[mode];

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const otp = (email: string, shouldCreateUser: boolean) =>
    supabase.auth.signInWithOtp({ email, options: { shouldCreateUser } });

  /** Sends a code and returns the mode the code belongs to, or null on failure. */
  const sendOtp = async (email: string, wanted: Mode): Promise<Mode | null> => {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      // Both modes ask for an existing account first, so Sign up never "creates" an account that already exists.
      const { error: loginError } = await otp(email, false);
      if (!loginError) {
        if (wanted === 'signup') setNotice('You already have a Kiln account, so we sent a log-in code instead.');
        setCooldown(COOLDOWN_SECONDS);
        return 'login';
      }
      if (!noAccount(loginError)) {
        setError(sendError(loginError));
        return null;
      }
      if (wanted === 'login') {
        setError('There\'s no Kiln account for that email. Create one below.');
        return null;
      }
      const { error: signupError } = await otp(email, true);
      if (signupError) {
        setError(sendError(signupError));
        return null;
      }
      setCooldown(COOLDOWN_SECONDS);
      return 'signup';
    } catch {
      setError(SEND_FAILED);
      return null;
    } finally {
      setPending(false);
    }
  };

  const handleSendCode = async () => {
    if (pending) return;
    const normalized = emailInput.trim().toLowerCase();
    setEmailInput(normalized);
    if (!EMAIL_PATTERN.test(normalized)) {
      setError('Enter a valid email address.');
      return;
    }
    const sentAs = await sendOtp(normalized, mode);
    if (sentAs) {
      setMode(sentAs);
      setSubmittedEmail(normalized);
      setCode('');
      setStep('code');
    }
  };

  const handleResend = async () => {
    if (pending || cooldown > 0 || !submittedEmail) return;
    // The first send already settled the mode (a sign-up's account now exists unconfirmed), so resend as that mode.
    setPending(true);
    setError(null);
    try {
      const { error: authError } = await otp(submittedEmail, mode === 'signup');
      if (authError) setError(sendError(authError));
      else setCooldown(COOLDOWN_SECONDS);
    } catch {
      setError(SEND_FAILED);
    } finally {
      setPending(false);
    }
  };

  const handleVerify = async (value: string) => {
    if (pending || verifyingRef.current) return;
    const cleaned = value.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    verifyingRef.current = true;
    setPending(true);
    setError(null);
    // Set before verifying: SIGNED_IN fires inside verifyOtp, and the first signed-in screen must be the confirmation.
    const isNew = mode === 'signup';
    if (isNew) setNewAccount(true);
    try {
      const { error: authError } = await supabase.auth.verifyOtp({
        email: submittedEmail,
        token: cleaned,
        type: 'email',
      });
      if (authError) {
        if (isNew) setNewAccount(false);
        setError("That code didn't work.");
        return;
      }
      // Stack.Protected switches to `/` (or `/welcome` for a new account) once SIGNED_IN arrives.
    } catch {
      if (isNew) setNewAccount(false);
      setError("That code didn't work.");
    } finally {
      verifyingRef.current = false;
      setPending(false);
    }
  };

  const openForm = (next: Mode) => {
    setMode(next);
    setStep('email');
    setCode('');
    setError(null);
    setNotice(null);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          {step === 'welcome' ? (
            <>
              <View style={styles.head}>
                <Text style={[type.overline, styles.sand]}>Kiln</Text>
                <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
                  Every meal and every set, in one place.
                </Text>
                <Text style={[type.body, styles.muted]}>
                  An offline-first macro and workout tracker for your phone and desktop.
                </Text>
              </View>

              <Tile cream style={styles.card}>
                <View style={styles.features}>
                  {FEATURES.map((f) => (
                    <View key={f.icon} style={styles.feature}>
                      <View style={styles.featureIcon}>
                        <Icon color={colors.onCream} name={f.icon} size={18} />
                      </View>
                      <Text style={[type.body, styles.onCream, styles.featureText]}>{f.text}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.cardActions}>
                  <Button label="Create an account" onPress={() => openForm('signup')} variant="dark" />
                  <Button label="Log in" onPress={() => openForm('login')} variant="outlineOnCream" />
                </View>
              </Tile>
            </>
          ) : step === 'email' ? (
            <>
              <View style={styles.head}>
                {mode === 'signup' ? (
                  <View style={styles.badge}>
                    <Icon color={colors.cream} name="plus" size={14} />
                    <Text style={[type.caption, styles.cream]}>New account</Text>
                  </View>
                ) : null}
                <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
                  {copy.title}
                </Text>
                <Text style={[type.body, styles.muted]}>{copy.lead}</Text>
              </View>

              <Field
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                editable={!pending}
                invalid={!!error}
                keyboardType="email-address"
                label="Email"
                onChangeText={(value) => {
                  setEmailInput(value);
                  if (error) setError(null);
                }}
                onSubmitEditing={() => void handleSendCode()}
                placeholder="you@example.com"
                returnKeyType="send"
                textContentType="emailAddress"
                value={emailInput}
              />

              {error ? <ErrorText>{error}</ErrorText> : null}

              <Button
                disabled={pending}
                label={pending ? 'Sending…' : copy.send}
                onPress={() => void handleSendCode()}
                variant="cream"
              />

              <View style={styles.secondaryActions}>
                <Button disabled={pending} label="Back" onPress={() => setStep('welcome')} />
                <Button
                  disabled={pending}
                  label={copy.switchLabel}
                  onPress={() => openForm(mode === 'login' ? 'signup' : 'login')}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.head}>
                {mode === 'signup' ? (
                  <View style={styles.badge}>
                    <Icon color={colors.cream} name="plus" size={14} />
                    <Text style={[type.caption, styles.cream]}>New account</Text>
                  </View>
                ) : null}
                <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
                  {mode === 'signup' ? 'Confirm your email' : 'Check your email'}
                </Text>
                <Text style={[type.body, styles.muted]}>
                  Enter the 6-digit code sent to <Text style={styles.ink}>{submittedEmail}</Text>.
                </Text>
                {notice ? <Text style={[type.small, styles.sand]}>{notice}</Text> : null}
              </View>

              <Field
                autoComplete="one-time-code"
                editable={!pending}
                invalid={!!error}
                keyboardType="number-pad"
                label="6-digit code"
                onChangeText={(value) => {
                  // No maxLength prop: pasting "123 456" (7 chars) must reach onChangeText before stripping spaces.
                  const next = value.replace(/\D/g, '').slice(0, 6);
                  setCode(next);
                  if (error && next !== code) setError(null);
                  if (next.length === 6 && next !== code) void handleVerify(next);
                }}
                onSubmitEditing={() => void handleVerify(code)}
                placeholder="000000"
                returnKeyType="done"
                style={styles.codeInput}
                textContentType="oneTimeCode"
                value={code}
              />

              {error ? <ErrorText>{error}</ErrorText> : null}

              <Button
                disabled={pending}
                label={pending ? 'Verifying…' : copy.verify}
                onPress={() => void handleVerify(code)}
                variant="cream"
              />

              <View style={styles.secondaryActions}>
                <Button
                  disabled={pending || cooldown > 0}
                  label={cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
                  onPress={() => void handleResend()}
                />
                <Button disabled={pending} label="Use a different email" onPress={() => openForm(mode)} />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.board },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: layout.gutter },
  column: { width: '100%', maxWidth: 400, gap: space.xl },
  head: { gap: space.sm },
  codeInput: { ...type.title, ...tabular, textAlign: 'center', letterSpacing: 8 },
  secondaryActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginHorizontal: -space.md,
  },
  card: { gap: space.xl, padding: space.xl },
  features: { gap: space.lg },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.creamTrack,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: { flex: 1 },
  cardActions: { gap: space.sm },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: 999,
    backgroundColor: colors.sandDeep,
  },
  ink: { color: colors.ink },
  sand: { color: colors.sand },
  cream: { color: colors.cream },
  onCream: { color: colors.onCream },
  muted: { color: colors.inkMuted },
});
