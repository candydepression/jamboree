// The two things the app asks the phone for: permission to send pushes, and one location reading
// to find your neighborhood. Neither is asked for before the person reaches the step that needs it.
import * as Device from 'expo-device';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { savePushToken } from './api';
import { setAreaFromLocation } from './auth';

/** How pushes look while the app is open: shown, with sound only if the database said "ping". */
Notifications.setNotificationHandler({
  handleNotification: async (n) => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: n.request.content.sound != null,
    shouldSetBadge: false,
  }),
});

/**
 * Ask for push permission and register this phone. Returns false when the person said no, or
 * on a simulator (no pushes there). Safe to call again; the database keeps one row per phone.
 */
export async function registerForPushes(projectId: string): Promise<boolean> {
  if (!Device.isDevice || Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'jams',
      // eslint-disable-next-line import/namespace -- the enum is re-exported; tsc checks it
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await savePushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  return true;
}

/**
 * Sign-up step 5, "use my location": one rough reading, sent to the database, which keeps only
 * the neighborhood. Returns the neighborhood name, or null if the person said no.
 */
export async function areaFromPhone(): Promise<string | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  return setAreaFromLocation(here.coords.latitude, here.coords.longitude);
}

/** Which jam a tapped push belongs to, so the app can open its page. */
export function jamFromPush(r: Notifications.NotificationResponse): string | null {
  const data = r.notification.request.content.data as { jam_id?: unknown } | undefined;
  return typeof data?.jam_id === 'string' ? data.jam_id : null;
}
