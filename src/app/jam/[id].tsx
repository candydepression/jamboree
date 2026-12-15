// The jam page is built after its sample is ok'd. For now it shows which jam you tapped.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { jamPage } from '@/currant/api';
import { Name, Screen, TopBar, Words } from '@/currant/ui/parts';

export default function Jam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    jamPage(id).then((p) => setName('removed' in p ? 'not in this jam' : p.what)).catch(() => setName('jam'));
  }, [id]);
  return (
    <Screen top={<TopBar back="tonight" kind="jam" />}>
      <Name>{name ?? '…'}</Name>
      <Words soft>the full jam page is built next.</Words>
    </Screen>
  );
}
