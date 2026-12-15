// The jam page is build step 3. For now it shows which jam you tapped.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { jamPage } from '@/currant/api';
import { Gap, Line, Name, Page, TopBar } from '@/currant/ui/parts';

export default function Jam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    jamPage(id).then((p) => setName('removed' in p ? 'you’re not in this jam' : p.what)).catch(() => setName('jam'));
  }, [id]);
  return (
    <Page top={<TopBar back="home" />}>
      <Name>{name ?? ' '}</Name>
      <Gap />
      <Line soft>the full jam page is built next.</Line>
    </Page>
  );
}
