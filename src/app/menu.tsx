// Menu. Drawing: docs/look/pages/42-Menu.jpg. Only sign out works so far; the other rows say so
// instead of opening an empty page. "1 new" on friends comes with the friends page.
import { router } from 'expo-router';

import { signOut } from '@/currant/auth';
import { Gap, Name, Page, Row, TopBar } from '@/currant/ui/parts';

export default function Menu() {
  return (
    <Page top={<TopBar back="home" />}>
      <Name>menu</Name>
      <Gap />
      <Row title="my profile" detail="not built yet" />
      <Row title="friends" detail="not built yet" />
      <Row title="my places" detail="not built yet" />
      <Row title="pushes" detail="not built yet" />
      <Row title="sign out" onPress={() => { signOut().then(() => router.replace('/')); }} />
      <Row title="delete my account" detail="not built yet" />
    </Page>
  );
}
