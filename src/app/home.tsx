// Home: the chosen day (tonight first), the week, who's up for playing, and that day's jams as a list
// or on the map. Drawings: docs/look/pages/04 (list), 05 (map), 07 (nothing tonight), 08 (loading),
// 09 (no internet). The map is the street map in the new colours; the neighborhood drawing in 05 is
// a proposal Sido hasn't decided.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { mapJams, type MapJam } from '@/currant/api';
import { areaLine, countWords, emptyLine, friendsOn, isOverStatus, needWords, toPin, week } from '@/currant/home';
import JamMap from '@/currant/map/JamMap';
import { clock } from '@/currant/time';
import {
  Big, Box, CountLine, Gap, JamRow, Line, Notice, Page, Pair, Row, TopBar, Week, type WeekDay,
} from '@/currant/ui/parts';
import { useGrid } from '@/currant/ui/tokens';

export default function Home() {
  const { u } = useGrid();
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [lastGood, setLastGood] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [onMap, setOnMap] = useState(false);

  // Load now and every minute while home is open. On a failure keep the last good result and say
  // how old it is; retry quietly.
  useFocusEffect(useCallback(() => {
    let live = true;
    const load = () => mapJams(7)
      .then((j) => { if (live) { setJams(j); setLastGood(new Date()); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, []));

  const days = useMemo(() => week(jams ?? []), [jams]);
  const day = days[chosen];
  const strip: WeekDay[] = days.map((d) => ({ key: d.key, word: d.wd, date: d.date, full: d.jams.length > 0 }));
  const mine = jams?.find((j) => j.you_are_in && !isOverStatus(j.status));
  const open = (id: string) => router.push({ pathname: '/jam/[id]', params: { id } });
  const friends = friendsOn(day);
  const { count, on } = countWords(day);
  const pins = useMemo(() => day.jams.map(toPin), [day]);

  return (
    <Page top={<TopBar home action="menu" onAction={() => router.push('/menu')} />}
      bottom={<Pair second={{ label: 'find a jam', onPress: () => router.push('/find') }}
        main={{ label: 'make a jam', onPress: () => router.push('/make') }} />}>
      {onMap ? null : <><Big>{chosen === 0 ? 'tonight' : day.wd}</Big><Gap /></>}
      <Week days={strip} chosen={chosen} onPick={setChosen} />
      <Gap />
      {failed && jams ? (
        <><Notice lead="no internet.">{lastGood ? `this is from ${clock(lastGood)}.` : undefined}</Notice><Gap /></>
      ) : null}

      {failed && !jams ? (
        <Notice lead="can’t reach currant.">trying again in a minute.</Notice>
      ) : jams === null ? (
        <>
          <Line>looking for jams.</Line>
          <Gap n={4} />
          {[0, 1, 2].map((i) => <Box key={i} w={28} h={8} />)}
        </>
      ) : day.jams.length === 0 ? (
        <Line>{emptyLine(days, chosen)}</Line>
      ) : (
        <>
          {friends.length ? <Line>{`${friends.join(' and ').replace(/ and (?=.* and )/g, ', ')} ${friends.length === 1 ? 'is' : 'are'} up for playing.`}</Line> : null}
          <CountLine count={count} on={on ?? undefined} action={onMap ? 'see the list' : 'see the map'} onAction={() => setOnMap(!onMap)} />
          <Gap n={2} />
          {onMap ? (
            <JamMap pins={pins} fitKey={`${day.key}`} onTap={open} height={28 * u + 1} />
          ) : (
            <View>
              {day.jams.map((j) => (
                <JamRow key={j.jam_id} time={clock(j.starts_at)} name={j.what} area={areaLine(j)}
                  count={`${j.players} in`} need={needWords(j)} on={j.status === 'on'} yours={j.you_are_in}
                  over={isOverStatus(j.status)} onPress={() => open(j.jam_id)} />
              ))}
            </View>
          )}
        </>
      )}
      {mine && (onMap || !day.jams.some((j) => j.jam_id === mine.jam_id)) ? (
        <>
          <Gap n={2} />
          <Row you title={`your jam, ${clock(mine.starts_at)}`} right={mine.what} onPress={() => open(mine.jam_id)} />
        </>
      ) : null}
    </Page>
  );
}
