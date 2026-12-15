// Find a jam: every jam you can see this week, grouped by day, in time order. Days with nothing are
// skipped. Your own jam has the thick edge. Drawing: docs/look/pages/06-Find.jpg
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { mapJams, type MapJam } from '@/currant/api';
import { areaLine, dayLabel, isOverStatus, needWords, week } from '@/currant/home';
import { clock } from '@/currant/time';
import { Box, Gap, JamRow, Line, Name, Notice, Page, Txt, TopBar } from '@/currant/ui/parts';

export default function Find() {
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    mapJams(7).then((j) => { setJams(j); setFailed(false); }).catch(() => setFailed(true));
  }, []));
  const days = week(jams ?? []).map((d, i) => ({ d, i })).filter(({ d }) => d.jams.length);
  const open = (id: string) => router.push({ pathname: '/jam/[id]', params: { id } });

  return (
    <Page top={<TopBar back="home" action="make a jam" onAction={() => router.push('/make')} />}>
      <Name>this week</Name>
      <Gap />
      {failed && !jams ? <Notice lead="can’t reach currant.">go back and try again.</Notice>
        : jams === null ? <>{[0, 1, 2].map((i) => <Box key={i} w={28} h={8} />)}</>
        : days.length === 0 ? <Line>no jams this week yet. make one, and your friends will see it.</Line>
        : days.map(({ d, i }) => (
          <View key={d.key}>
            <Txt kind="bold" accessibilityRole="header">{dayLabel(d, i)}</Txt>
            {d.jams.map((j) => (
              <JamRow key={j.jam_id} time={clock(j.starts_at)} name={j.what} area={areaLine(j)}
                count={`${j.players} in`} need={needWords(j)} on={j.status === 'on'} yours={j.you_are_in}
                over={isOverStatus(j.status)} onPress={() => open(j.jam_id)} />
            ))}
            <Gap />
          </View>
        ))}
    </Page>
  );
}
