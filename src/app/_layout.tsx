import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { startAnalytics } from '@/analytics';
import { useSession } from '@/auth/session';
import { DEMO } from '@/data/mode';
import { ErrorScreen } from '@/features/auth/ErrorScreen';
import { colour } from '@/ui/tokens';

export default function RootLayout() {
  // The web preview build inlines its fonts in the page (scripts/build-preview.cjs).
  const inlineFonts = DEMO && Platform.OS === 'web';
  const [fontsLoaded] = useFonts(inlineFonts ? {} : { BricolageGrotesque_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const status = useSession((s) => s.status);

  useEffect(() => useSession.getState().start(), []);
  useEffect(() => startAnalytics(), []);
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = 'en-GB';
  }, []);

  if (!fontsLoaded || status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colour.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colour.primary} accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      {status === 'error' ? (
        <ErrorScreen />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colour.background } }}>
          <Stack.Protected guard={status === 'signedIn'}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={status !== 'signedIn'}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="join/[token]" />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
