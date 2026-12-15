// Home: tonight's jams as a list of jam cells, then find a jam / make a jam.
// Reference drawing: option 3 after review on "c, closer" (rulebook). The map comes back once
// its pins are drawn in this look and ok'd.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { mapJams, type MapJam } from '@/currant/api';
import { bandFor, dayLine, week, yourJamStep } from '@/currant/home';
import { shortTime } from '@/currant/time';
import { BigWord, Button, JamCell, Pair, Screen, T, TopBar, Words, useWidth } from '@/currant/ui/parts';
import { edge, ink, sq } from '@/currant/ui/tokens';

export default function Home() {
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let live = true;
    const load = () => mapJams(7).then((j) => { if (live) { setJams(j); setFailed(false); } }).catch(() => live && setFailed(true));
    load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, []));

  const tonight = useMemo(() => week(jams ?? [])[0], [jams]);
  const later = useMemo(() => week(jams ?? []).slice(1).reduce((n, d) => n + d.jams.length, 0), [jams]);
  const mine = jams?.find((j) => j.you_are_in);
  const open = useCallback((id: string) => router.push({ pathname: '/jam/[id]', params: { id } }), []);

  return (
    <Screen top={<TopBar home />}
      bottom={
        <Pair left={<Button label="find a jam" onPress={() => router.push('/find')} />}
          right={<Button main label="make a jam" onPress={() => router.push('/make')} />} />
      }>
      <BigWord line={jams ? dayLine(tonight) : ' '}>tonight</BigWord>
      {mine ? <YourJam jam={mine} onPress={() => open(mine.jam_id)} /> : null}
      {failed ? (
        <Words>can’t reach currant right now. trying again in a minute.</Words>
      ) : jams === null ? (
        <Words soft>looking for jams…</Words>
      ) : tonight.jams.length === 0 ? (
        <Words>
          {later
            ? `nothing tonight yet. ${later} ${later === 1 ? 'jam' : 'jams'} later this week: find a jam to see them, or make one.`
            : 'nothing tonight yet. you see jams your friends and their friends are in. make one, or add a friend to see more.'}
        </Words>
      ) : (
        tonight.jams.map((j) => (
          <JamCell key={j.jam_id} time={shortTime(j.starts_at)} on={j.status === 'on'} name={j.what} area={j.area}
            band={bandFor(j)} onPress={() => open(j.jam_id)} />
        ))
      )}
    </Screen>
  );
}

/** The jam you're in, as one sentence with the 2px "you" line at its left. Tap to open it. */
function YourJam({ jam, onPress }: { jam: MapJam; onPress: () => void }) {
  const width = useWidth();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ marginLeft: edge.left - sq(1) / 2, width: width + sq(1) / 2, marginBottom: sq(2),
        borderLeftWidth: 2, borderLeftColor: ink.sage, paddingLeft: sq(1) / 2 - 2, backgroundColor: pressed ? ink.tint : 'transparent' })}>
      <View style={{ paddingVertical: 4 }}>
        <T kind="text">you’re in {jam.what}, {shortTime(jam.starts_at)}. {yourJamStep(jam)}.</T>
      </View>
    </Pressable>
  );
}
