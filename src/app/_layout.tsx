import { FragmentMono_400Regular } from '@expo-google-fonts/fragment-mono';
import {
  SchibstedGrotesk_400Regular, SchibstedGrotesk_700Bold, useFonts,
} from '@expo-google-fonts/schibsted-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/currant/session';
import { useInk } from '@/currant/ui/tokens';

SplashScreen.preventAutoHideAsync();

export default function Root() {
  const [fonts] = useFonts({ SchibstedGrotesk_400Regular, SchibstedGrotesk_700Bold, FragmentMono_400Regular });
  if (!fonts) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// Sign-up is the first screen in the app (no browsing before it, Dec 1). Signed in without a name:
// only the name step is open. Signed in with a name: the app.
function Gate() {
  const c = useInk();
  const scheme = useColorScheme();
  const { ready } = useSession();
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.paper }} />;
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="sign-up/phone" />
        <Stack.Screen name="sign-up/code" />
        <Stack.Screen name="sign-up/name" options={{ gestureEnabled: false }} />
        <Stack.Screen name="home" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}
