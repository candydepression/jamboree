// Find a jam: what's on the map, as a list. Tonight first, then the rest of the week.
// Sample: screens v6 "find a jam".
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { mapJams, type MapJam } from '@/currant/api';
import { needsText, week } from '@/currant/home';
import { shortTime } from '@/currant/time';
import { Row, Screen, Section, T, TopBar } from '@/currant/ui/parts';
import { edge } from '@/currant/ui/tokens';

const detail = (j: MapJam, day?: string) =>
  [day ? `${day} ${shortTime(j.starts_at)}` : shortTime(j.starts_at), j.area,
    j.status === 'on' ? 'on' : (needsText(j) ?? (j.has_place ? `${j.players} playing` : 'needs a place'))].join(' · ');

export default function Find() {
  const [jams, setJams] = useState<MapJam[] | null>(null);
  useFocusEffect(useCallback(() => { mapJams(7).then(setJams).catch(() => setJams([])); }, []));
  const days = week(jams ?? []);
  const later = days.slice(1).flatMap((d) => d.jams.map((j) => ({ j, day: d.word })));
  const open = (id: string) => router.push({ pathname: '/jam/[id]', params: { id } });

  return (
    <Screen top={<TopBar back="map" kind="find a jam" />}>
      <T style={{ marginHorizontal: edge.text, marginBottom: 16 }}>jams your friends and their friends are in.</T>
      {jams === null ? <T soft style={{ marginHorizontal: edge.text }}>looking for jams…</T> : (
        <>
          <Section tab="tonight" count={String(days[0].jams.length)}>
            {days[0].jams.length ? days[0].jams.map((j, i) => (
              <Row key={j.jam_id} first={i === 0} title={j.what} detail={detail(j)} onPress={() => open(j.jam_id)} />
            )) : <Row first title="nothing tonight yet." />}
          </Section>
          <Section tab="this week" count={String(later.length)}>
            {later.length ? later.map(({ j, day }, i) => (
              <Row key={j.jam_id} first={i === 0} title={j.what} detail={detail(j, day)} onPress={() => open(j.jam_id)} />
            )) : <Row first title="nothing else this week yet." />}
          </Section>
        </>
      )}
    </Screen>
  );
}
