// Menu. Profile, friends, my places and settings come later; sign out works now.
import { router } from 'expo-router';

import { signOut } from '@/currant/auth';
import { Row, Screen, Section, TopBar } from '@/currant/ui/parts';

export default function Menu() {
  return (
    <Screen top={<TopBar back="map" kind="menu" />}>
      <Section tab="you" top={16}>
        <Row first title="my profile" detail="comes later" />
        <Row title="friends" detail="comes later" />
        <Row title="my places" detail="comes later" />
        <Row title="settings" detail="comes later" />
      </Section>
      <Section tab="account">
        <Row first title="sign out" onPress={() => { signOut().then(() => router.replace('/')); }} />
      </Section>
    </Screen>
  );
}
