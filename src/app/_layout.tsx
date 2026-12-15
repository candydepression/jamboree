import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/currant/session';
import { FONT, ink } from '@/currant/ui/tokens';

SplashScreen.preventAutoHideAsync();

export default function Root() {
  // Archivo at 125% width, weight 400: the one font (rulebook, Type).
  const [fonts] = useFonts({ [FONT]: require('../../assets/fonts/Archivo-Expanded-Regular.ttf') });
  if (!fonts) return null;
  return (
    <SafeAreaProvider>
      <PhoneFrame>
        <SessionProvider>
          <Gate />
        </SessionProvider>
      </PhoneFrame>
    </SafeAreaProvider>
  );
}

// Sign-up is the first screen in the app (no browsing before it, Dec 1). Signed in without a name:
// only the name step is open. Signed in with a name: the app.
function Gate() {
  const { ready } = useSession();
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: ink.cream }} />;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ink.cream } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="sign-up/phone" />
        <Stack.Screen name="sign-up/code" />
        <Stack.Screen name="sign-up/name" options={{ gestureEnabled: false }} />
        <Stack.Screen name="home" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}

// currant is a phone app. The web preview is only for trying it out, so on a wide screen it shows
// a phone-sized column (iPhone 13/14 size) in the middle of the window. Phones get the full screen.
function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web' || width < 600) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: '#e9e6dc', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 390, height: Math.min(844, height - 32), borderWidth: 1, borderColor: ink.grid, overflow: 'hidden' }}>
        {children}
      </View>
    </View>
  );
}
