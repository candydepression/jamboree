import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight';
import { RadioCanadaBig_400Regular, RadioCanadaBig_600SemiBold, useFonts } from '@expo-google-fonts/radio-canada-big';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/currant/session';
import { useColor } from '@/currant/ui/tokens';

SplashScreen.preventAutoHideAsync();

export default function Root() {
  // Radio Canada Big, regular and semibold: the one family (docs/look/CURRANT-LOOK.md, Type).
  // Inter Tight semibold: the logo's word only.
  const [fonts] = useFonts({ RadioCanadaBig_400Regular, RadioCanadaBig_600SemiBold, InterTight_600SemiBold });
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
  const c = useColor();
  // Native page motion: iOS push with swipe-back, Android's own. Reduced motion: fades only.
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.paper }} />;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper },
        animation: still ? 'fade' : 'default', gestureEnabled: true, fullScreenGestureEnabled: true }}>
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
  const c = useColor();
  if (Platform.OS !== 'web' || width < 600) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: c.full, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 390, height: Math.min(844, height - 32), borderWidth: 1, borderColor: c.ink, overflow: 'hidden' }}>
        {children}
      </View>
    </View>
  );
}
