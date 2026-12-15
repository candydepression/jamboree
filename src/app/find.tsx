// Find a jam: every jam you can see this week, in time order, as jam cells. The day sits in each
// jam's time line ("wed 16 · 8 pm"), so there are no day headers that look like jams.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { mapJams, type MapJam } from '@/currant/api';
import { bandFor, week } from '@/currant/home';
import { shortTime } from '@/currant/time';
import { BigWord, JamCell, Screen, TopBar, Words } from '@/currant/ui/parts';

export default function Find() {
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    mapJams(7).then((j) => { setJams(j); setFailed(false); }).catch(() => setFailed(true));
  }, []));
  const list = week(jams ?? []).flatMap((d) => d.jams.map((j) => ({ j, day: d.word === 'tonight' ? 'tonight' : `${d.word} ${d.date}` })));
  const open = (id: string) => router.push({ pathname: '/jam/[id]', params: { id } });

  return (
    <Screen top={<TopBar back="tonight" kind="find a jam" />}>
      <BigWord line={jams ? `${list.length} ${list.length === 1 ? 'jam' : 'jams'} your friends and their friends are in` : ' '}>this week</BigWord>
      {failed ? <Words>can’t reach currant right now. go back and try again.</Words>
        : jams === null ? <Words soft>looking for jams…</Words>
        : list.length === 0 ? <Words>nothing this week yet. make a jam, or add a friend to see more.</Words>
        : list.map(({ j, day }) => (
          <JamCell key={j.jam_id} time={`${day} · ${shortTime(j.starts_at)}`} on={j.status === 'on'} name={j.what}
            area={j.area} band={bandFor(j)} onPress={() => open(j.jam_id)} />
        ))}
    </Screen>
  );
}
