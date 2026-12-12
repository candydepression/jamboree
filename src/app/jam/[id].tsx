// The jam page is the next build step. For now it shows which jam you tapped.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { jamPage } from '@/currant/api';
import { Question, Screen, T, TopBar } from '@/currant/ui/parts';
import { edge } from '@/currant/ui/tokens';

export default function Jam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    jamPage(id).then((p) => setName('removed' in p ? 'not in this jam' : p.what)).catch(() => setName('jam'));
  }, [id]);
  return (
    <Screen top={<TopBar back="map" kind="jam" />}>
      <Question>{name ?? '…'}</Question>
      <T soft style={{ marginHorizontal: edge.text }}>the full jam page comes next.</T>
    </Screen>
  );
}
