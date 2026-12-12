import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, ErrorText, Field } from '../components/ui';

import { supabase } from '../db/supabase';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOLDOWN_SECONDS = 60;

type Step = 'email' | 'code';

function isRateLimitError(error: { status?: number }): boolean {
  return error.status === 429;
}

export default function SignInScreen() {
  const [step, setStep] = useState<Step>('email');
  const [emailInput, setEmailInput] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const verifyingRef = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const sendOtp = async (normalizedEmail: string): Promise<boolean> => {
    setPending(true);
    setError(null);
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: false },
      });
      if (authError) {
        setError(
          isRateLimitError(authError)
            ? 'Please wait a minute before requesting another code.'
            : "Couldn't send a code to that email.",
        );
        return false;
      }
      setCooldown(COOLDOWN_SECONDS);
      return true;
    } catch {
      setError("Couldn't send a code to that email.");
      return false;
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
    const ok = await sendOtp(normalized);
    if (ok) {
      setSubmittedEmail(normalized);
      setCode('');
      setStep('code');
    }
  };

  const handleResend = async () => {
    if (pending || cooldown > 0 || !submittedEmail) return;
    await sendOtp(submittedEmail);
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
    try {
      const { error: authError } = await supabase.auth.verifyOtp({
        email: submittedEmail,
        token: cleaned,
        type: 'email',
      });
      if (authError) {
        setError("That code didn't work.");
        return;
      }
      // Stack.Protected switches to `/` once onAuthStateChange delivers SIGNED_IN.
    } catch {
      setError("That code didn't work.");
    } finally {
      verifyingRef.current = false;
      setPending(false);
    }
  };

  const handleUseDifferentEmail = () => {
    setStep('email');
    setCode('');
    setError(null);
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
          {step === 'email' ? (
            <>
              <View style={styles.head}>
                <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
                  Sign in to Kiln
                </Text>
                <Text style={[type.body, styles.muted]}>
                  Enter your email to get a 6-digit sign-in code.
                </Text>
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
                label={pending ? 'Sending…' : 'Send code'}
                onPress={() => void handleSendCode()}
                variant="cream"
              />
            </>
          ) : (
            <>
              <View style={styles.head}>
                <Text accessibilityRole="header" style={[type.largeTitle, styles.ink]}>
                  Check your email
                </Text>
                <Text style={[type.body, styles.muted]}>
                  Enter the 6-digit code sent to <Text style={styles.ink}>{submittedEmail}</Text>.
                </Text>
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
                label={pending ? 'Verifying…' : 'Verify'}
                onPress={() => void handleVerify(code)}
                variant="cream"
              />

              <View style={styles.secondaryActions}>
                <Button
                  disabled={pending || cooldown > 0}
                  label={cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
                  onPress={() => void handleResend()}
                />
                <Button disabled={pending} label="Use a different email" onPress={handleUseDifferentEmail} />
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
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
});
