import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { signOutLocal, useSession } from '../auth';
import { colors, type } from '../components/theme';
import { Button } from '../components/ui';
import { startAutoSync, stopAutoSync } from '../data/autoSync';

function SignOutButton() {
  return <Button label="Sign out" onPress={signOutLocal} />;
}

export default function RootLayout() {
  const { session, loading, newAccount } = useSession();
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) startAutoSync(userId);
    else stopAutoSync();
  }, [userId]);

  if (loading) {
    return (
      <View style={styles.splash}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerRight: session ? () => <SignOutButton /> : undefined,
          headerStyle: { backgroundColor: colors.board },
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          headerTitleAlign: 'left',
          headerTitleStyle: { fontSize: type.bodyStrong.fontSize, fontWeight: type.bodyStrong.fontWeight, color: colors.ink },
          contentStyle: { backgroundColor: colors.board },
        }}
      >
        {/* New authenticated screens go inside this group. */}
        <Stack.Protected guard={!!session && !newAccount}>
          {/* Today draws its own date bar in place of the header. */}
          <Stack.Screen name="index" options={{ title: 'Kiln', headerShown: false }} />
          <Stack.Screen name="targets" options={{ title: 'Daily targets', headerShown: false }} />
          <Stack.Screen name="search" options={{ title: 'Add food', headerShown: false }} />
          <Stack.Screen name="food/new" options={{ title: 'New food', headerShown: false }} />
          <Stack.Screen name="food/[id]" options={{ title: 'Edit food', headerShown: false }} />
          <Stack.Screen name="scan" options={{ title: 'Scan barcode', headerShown: false }} />
          <Stack.Screen name="meals" options={{ title: 'Saved meals', headerShown: false }} />
          <Stack.Screen name="workouts/index" options={{ title: 'Workouts', headerShown: false }} />
          <Stack.Screen name="workouts/template" options={{ title: 'Workout template', headerShown: false }} />
          <Stack.Screen name="workouts/session" options={{ title: 'Workout', headerShown: false }} />
        </Stack.Protected>

        {/* A brand-new account sees only its confirmation screen until it's dismissed. */}
        <Stack.Protected guard={!!session && newAccount}>
          <Stack.Screen name="welcome" options={{ title: 'Welcome', headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.board,
  },
});
