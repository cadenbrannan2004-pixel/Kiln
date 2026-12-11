import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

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
        <View style={styles.card}>
          <Text style={styles.brand}>Kiln</Text>

          {step === 'email' ? (
            <>
              <Text style={styles.heading}>Sign in</Text>
              <Text style={styles.subtitle}>
                Enter your email to get a 6-digit sign-in code.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  editable={!pending}
                  keyboardType="email-address"
                  onChangeText={(value) => {
                    setEmailInput(value);
                    if (error) setError(null);
                  }}
                  onSubmitEditing={() => void handleSendCode()}
                  placeholder="you@example.com"
                  placeholderTextColor="#A1A1AA"
                  returnKeyType="send"
                  style={[styles.input, error ? styles.inputError : null]}
                  textContentType="emailAddress"
                  value={emailInput}
                />
              </View>

              {error ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {error}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => void handleSendCode()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed || pending) && styles.primaryButtonDisabled,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {pending ? 'Sending…' : 'Send code'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.heading}>Check your email</Text>
              <Text style={styles.subtitle}>
                Enter the 6-digit code sent to{' '}
                <Text style={styles.emailHighlight}>{submittedEmail}</Text>.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>6-digit code</Text>
                <TextInput
                  accessibilityLabel="6-digit code"
                  autoComplete="one-time-code"
                  editable={!pending}
                  keyboardType="number-pad"
                  onChangeText={(value) => {
                    // No maxLength prop: pasting "123 456" (7 chars) must reach onChangeText before stripping spaces.
                    const next = value.replace(/\D/g, '').slice(0, 6);
                    setCode(next);
                    if (error && next !== code) setError(null);
                    if (next.length === 6 && next !== code) void handleVerify(next);
                  }}
                  onSubmitEditing={() => void handleVerify(code)}
                  placeholder="000000"
                  placeholderTextColor="#A1A1AA"
                  returnKeyType="done"
                  style={[styles.input, styles.codeInput, error ? styles.inputError : null]}
                  textContentType="oneTimeCode"
                  value={code}
                />
              </View>

              {error ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {error}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => void handleVerify(code)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed || pending) && styles.primaryButtonDisabled,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {pending ? 'Verifying…' : 'Verify'}
                </Text>
              </Pressable>

              <View style={styles.secondaryActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={pending || cooldown > 0}
                  onPress={() => void handleResend()}
                  style={({ pressed }) => [
                    styles.linkButton,
                    (pressed || pending || cooldown > 0) && styles.linkDisabled,
                  ]}
                >
                  <Text style={styles.linkText}>
                    {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={pending}
                  onPress={handleUseDifferentEmail}
                  style={({ pressed }) => [styles.linkButton, (pressed || pending) && styles.linkDisabled]}
                >
                  <Text style={styles.linkText}>Use a different email</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F7F6F3',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E3DC',
    padding: 24,
  },
  brand: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#C2410C',
    marginBottom: 8,
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#18181B',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#52525B',
    marginBottom: 20,
  },
  emailHighlight: {
    fontWeight: '600',
    color: '#18181B',
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#27272A',
    marginBottom: 6,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: '#18181B',
    backgroundColor: '#FAFAFA',
  },
  codeInput: {
    textAlign: 'center',
    letterSpacing: 8,
    fontSize: 22,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#B91C1C',
    marginBottom: 14,
  },
  primaryButton: {
    height: 46,
    borderRadius: 10,
    backgroundColor: '#C2410C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.55,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  secondaryActions: {
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  linkButton: {
    paddingVertical: 4,
  },
  linkDisabled: {
    opacity: 0.45,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#52525B',
  },
});
