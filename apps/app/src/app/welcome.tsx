import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { setNewAccount, useSession } from '../auth';
import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, Tile } from '../components/ui';

const STEPS = [
  'Set your daily calorie and macro targets.',
  'Log your first meal: search a food or scan its barcode.',
  'Open Kiln on your phone or desktop with the same email.',
];

/** Shown once, right after a new account verifies. Dismissing it opens the signed-in app. */
export default function WelcomeScreen() {
  const email = useSession().session?.user.email;

  const finish = (toTargets: boolean) => {
    // Clearing the flag lets Stack.Protected swap this screen for Today; Targets is pushed on top once that has rendered.
    setNewAccount(false);
    if (toTargets) setTimeout(() => router.push('/targets'), 0);
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.column}>
        <Tile cream style={styles.card}>
          <View style={styles.head}>
            <Text style={[type.overline, styles.onCreamMuted]}>Account created</Text>
            <Text accessibilityRole="header" style={[type.largeTitle, styles.onCream]}>
              Your Kiln account is ready
            </Text>
            {email ? (
              <Text style={[type.body, styles.onCreamMuted]}>
                You&apos;re signed in as <Text style={styles.onCream}>{email}</Text>.
              </Text>
            ) : null}
          </View>

          <View style={styles.steps}>
            <Text style={[type.bodyStrong, styles.onCream]}>Next steps</Text>
            {STEPS.map((step, i) => (
              <View key={step} style={styles.step}>
                <View style={styles.stepNumber}>
                  <Text style={[type.small, tabular, styles.onCream]}>{i + 1}</Text>
                </View>
                <Text style={[type.body, styles.onCream, styles.stepText]}>{step}</Text>
              </View>
            ))}
          </View>

          <View style={styles.actions}>
            <Button label="Set my targets" onPress={() => finish(true)} variant="dark" />
            <Button label="Go to Today" onPress={() => finish(false)} variant="quietOnCream" />
          </View>
        </Tile>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: layout.gutter },
  column: { width: '100%', maxWidth: 440 },
  card: { gap: space.xl, padding: space.xl },
  head: { gap: space.sm },
  steps: { gap: space.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.creamEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1 },
  actions: { gap: space.sm },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
