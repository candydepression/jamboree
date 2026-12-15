// Menu. Profile, friends, my places and settings come later; sign out works now.
import { router } from 'expo-router';

import { signOut } from '@/currant/auth';
import { Gap, Line, Row, Screen, TopBar } from '@/currant/ui/parts';

export default function Menu() {
  return (
    <Screen top={<TopBar back="tonight" kind="menu" />}>
      <Gap n={2} />
      <Line>you</Line>
      <Row title="my profile" detail="comes later" />
      <Row title="friends" detail="comes later" />
      <Row title="my places" detail="comes later" />
      <Row title="settings" detail="comes later" />
      <Gap n={2} />
      <Line>account</Line>
      <Row title="sign out" onPress={() => { signOut().then(() => router.replace('/')); }} />
    </Screen>
  );
}
