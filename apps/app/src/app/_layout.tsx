import { Stack } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { signOutLocal, useSession } from '../auth';

function SignOutButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      onPress={signOutLocal}
      style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutPressed]}
    >
      <Text style={styles.signOutLabel}>Sign out</Text>
    </Pressable>
  );
}

export default function RootLayout() {
  const { session, loading } = useSession();

  if (loading) {
    return <View style={styles.splash} />;
  }

  return (
    <Stack
      screenOptions={{
        headerRight: session ? () => <SignOutButton /> : undefined,
      }}
    >
      {/* New authenticated screens go inside this group. */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" options={{ title: 'Kiln' }} />
      </Stack.Protected>

      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: '#F7F6F3',
  },
  signOutButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  signOutPressed: {
    opacity: 0.6,
  },
  signOutLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#52525B',
  },
});
