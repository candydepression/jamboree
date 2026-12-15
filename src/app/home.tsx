// Home (Sido, 2026-12-14 10:57–11:13 PM PT, prototype https://claude.ai/artifact/CFryMfWz5KnMAZidSPVRPE):
// top bar, the big word (tonight / tomorrow / full day name), the week, who's up for playing, the
// count line with the switch, then ONE content box: the map by default, or the list. Switching
// changes only what's inside that box (0.2s cross-fade); nothing above or below it moves.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { mapJams, type MapJam } from '@/currant/api';
import {
  areaLine, bigWord, countWords, emptyLine, friendsOn, peopleLine, isOverStatus, needWords, stripWord, toPin, week,
} from '@/currant/home';
import JamMap from '@/currant/map/JamMap';
import { clock } from '@/currant/time';
import {
  Big, Box, CountLine, Gap, JamRow, Line, Notice, Page, Pair, TopBar, Week, type WeekDay,
} from '@/currant/ui/parts';
import { useColor, useGrid } from '@/currant/ui/tokens';

export default function Home() {
  const { u } = useGrid();
  const c = useColor();
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [lastGood, setLastGood] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [onMap, setOnMap] = useState(true);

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

  // The cross-fade between map and list. Reduced motion: instant.
  const [fade] = useState(() => new Animated.Value(1)); // 1 = map showing
  const [still, setStill] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);
  const flip = () => {
    const next = !onMap;
    setOnMap(next);
    Animated.timing(fade, { toValue: next ? 1 : 0, duration: still ? 0 : 200, useNativeDriver: Platform.OS !== 'web' }).start();
  };

  const days = useMemo(() => week(jams ?? []), [jams]);
  const day = days[chosen];
  const strip: WeekDay[] = days.map((d, i) => ({ key: d.key, word: stripWord(d, i), date: d.date, full: d.jams.length > 0 }));
  const open = (id: string) => router.push({ pathname: '/jam/[id]', params: { id } });
  const friends = friendsOn(day);
  const { count, on } = countWords(day);
  const pins = useMemo(() => day.jams.map(toPin), [day]);
  const empty = jams !== null && day.jams.length === 0;

  return (
    <Page top={<TopBar home action="menu" onAction={() => router.push('/menu')} />}
      bottom={<Pair second={{ label: 'find a jam', onPress: () => router.push('/find') }}
        main={{ label: 'make a jam', onPress: () => router.push('/make') }} />}>
      <Big>{bigWord(day, chosen)}</Big>
      <Gap />
      <Week days={strip} chosen={chosen} onPick={setChosen} />
      <Gap />
      {failed && jams ? (
        <><Notice lead="no internet.">{lastGood ? `this is from ${clock(lastGood)}.` : undefined}</Notice><Gap /></>
      ) : null}
      {failed && !jams ? <><Notice lead="can’t reach currant.">trying again in a minute.</Notice><Gap /></> : null}

      {/* One 2u line, always there, so the box below never moves between days. The words are kept
          short enough for one line; at very large text sizes they may wrap rather than be cut. */}
      <View style={{ minHeight: 2 * u }}>
        <Line>{jams === null ? 'looking for jams.' : empty ? emptyLine(days, chosen) : peopleLine(friends)}</Line>
      </View>
      <CountLine count={jams === null || empty ? '' : count} on={on ?? undefined}
        action={onMap ? 'see the list' : 'see the map'} onAction={flip} />
      <Gap />

      {/* The content box: 28u x 26u. Map and list sit on top of each other and cross-fade. */}
      <View style={{ width: 28 * u + 1, height: 26 * u + 1 }}>
        <Animated.View pointerEvents={onMap ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}
          accessibilityElementsHidden={!onMap} importantForAccessibility={onMap ? 'auto' : 'no-hide-descendants'}>
          <JamMap pins={pins} onTap={open} height={26 * u + 1} />
        </Animated.View>
        <Animated.View pointerEvents={onMap ? 'none' : 'auto'}
          style={[StyleSheet.absoluteFill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), backgroundColor: c.paper }]}
          accessibilityElementsHidden={onMap} importantForAccessibility={onMap ? 'no-hide-descendants' : 'auto'}>
          <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
            {jams === null ? [0, 1, 2].map((i) => <Box key={i} w={28} h={8} />)
              : day.jams.map((j) => (
                <JamRow key={j.jam_id} time={clock(j.starts_at)} name={j.what} area={areaLine(j)}
                  count={`${j.players} in`} need={needWords(j)} on={j.status === 'on'} yours={j.you_are_in}
                  over={isOverStatus(j.status)} onPress={() => open(j.jam_id)} />
              ))}
          </ScrollView>
        </Animated.View>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: c.ink }]} />
      </View>
    </Page>
  );
}
