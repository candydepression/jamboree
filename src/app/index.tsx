// The front door. Signed out: sign-up starts right here (no browsing before it, Dec 1).
// Half signed up: the name step. Done: home.
import { Redirect } from 'expo-router';

import { useSession } from '@/currant/session';

import Phone from './sign-up/phone';

export default function Door() {
  const { me, needsName } = useSession();
  if (!me) return <Phone />;
  if (needsName) return <Redirect href="/sign-up/name" />;
  return <Redirect href="/home" />;
}
