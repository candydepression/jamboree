// Home: who's up for playing, and where. Week strip, one people-first sentence, the map, the key,
// then find a jam / make a jam (and the "your jam" bar once you're in one). Sample: screens v6 "home".
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, useColorScheme, View } from 'react-native';

import { mapJams, type MapJam } from '@/currant/api';
import { statusLine, toPin, week, whenWord, yourJamStep } from '@/currant/home';
import JamMap from '@/currant/map/JamMap';
import { shortTime } from '@/currant/time';
import { Main, Pair, Screen, Second, T, Tag } from '@/currant/ui/parts';
import { edge, useInk } from '@/currant/ui/tokens';

export default function Home() {
  const c = useInk();
  const dark = useColorScheme() === 'dark';
  const [jams, setJams] = useState<MapJam[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState(0);

  useFocusEffect(useCallback(() => {
    let live = true;
    const load = () => mapJams(7).then((j) => { if (live) { setJams(j); setFailed(false); } }).catch(() => live && setFailed(true));
    load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, []));

  const days = useMemo(() => week(jams ?? []), [jams]);
  const day = days[sel];
  const pins = useMemo(() => day.jams.map(toPin), [day]);
  const mine = jams?.find((j) => j.you_are_in);
  const open = useCallback((id: string) => router.push({ pathname: '/jam/[id]', params: { id } }), []);
  const empty = jams !== null && day.jams.length === 0;

  return (
    <Screen
      top={
        <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingLeft: edge.text, paddingRight: edge.box }}>
          <T kind="title" accessibilityRole="header">currant</T>
          <Pressable accessibilityRole="button" onPress={() => router.push('/menu')} hitSlop={8}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T>menu</T><MenuIcon color={c.ink} />
          </Pressable>
        </View>
      }
      bottom={
        <View style={{ gap: 8 }}>
          {mine ? (
            <View
              style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: edge.pad - 1,
                borderWidth: 1, borderColor: c.ink, backgroundColor: c.tint }}>
              <View style={{ flex: 1 }}>
                <T kind="label" soft>your jam · {yourJamStep(mine)}</T>
                <T numberOfLines={1}>{mine.what}, {shortTime(mine.starts_at)}</T>
              </View>
              <Tag label="open it" opens onPress={() => open(mine.jam_id)} />
            </View>
          ) : null}
          {empty && !mine ? (
            <Main label="make a jam" opens onPress={() => router.push('/make')} />
          ) : (
            <Pair left={<Second label="find a jam" onPress={() => router.push('/find')} />}
              right={<Main label="make a jam" opens onPress={() => router.push('/make')} />} />
          )}
        </View>
      }>
      <View style={{ marginHorizontal: edge.box, marginTop: 8, flexDirection: 'row', borderWidth: 1, borderColor: c.ink,
        backgroundColor: c.paper }}>
        {days.map((d, i) => (
          <Pressable key={d.key} accessibilityRole="tab" accessibilityState={{ selected: i === sel }}
            accessibilityLabel={`${d.word} ${d.date}, ${d.jams.length} jams`} onPress={() => setSel(i)}
            style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 4,
              borderLeftWidth: i ? 1 : 0, borderLeftColor: c.ink + '40',
              borderBottomWidth: i === sel ? 2 : 0, borderBottomColor: c.ink }}>
            <T kind={i === sel ? 'bodyBold' : 'label'} style={{ fontSize: 12, lineHeight: 16 }}>{d.word}</T>
            <T kind="count" style={{ fontSize: 16, lineHeight: 16 }}>{d.date}</T>
            <View style={{ flexDirection: 'row', gap: 4, height: 8 }}>
              {d.jams.slice(0, 3).map((j) => (
                <View key={j.jam_id} style={{ width: 8, height: 8, borderRadius: j.status === 'on' ? 0 : 4,
                  backgroundColor: j.status === 'on' ? c.on : c.ink }} />
              ))}
            </View>
          </Pressable>
        ))}
      </View>

      {failed ? (
        <T style={{ marginHorizontal: edge.text, marginTop: 16 }}>can’t reach currant right now. trying again in a minute.</T>
      ) : jams === null ? (
        <T soft style={{ marginHorizontal: edge.text, marginTop: 16 }}>looking for jams…</T>
      ) : empty ? (
        <View style={{ marginHorizontal: edge.box, marginTop: 16, height: 330, borderWidth: 1, borderColor: c.ink,
          backgroundColor: c.tint, justifyContent: 'center', paddingHorizontal: edge.box }}>
          <T kind="bodyBold">nothing {whenWord(sel, day)} yet.</T>
          <T>you see jams your friends and their friends are in. add a friend to see more.</T>
        </View>
      ) : (
        <>
          <T style={{ marginHorizontal: edge.text, marginTop: 16 }}>{statusLine(day, whenWord(sel, day))}</T>
          <View style={{ marginHorizontal: edge.box, marginTop: 8 }}>
            <JamMap pins={pins} fitKey={day.key} dark={dark} onTap={open} height={330} />
          </View>
          <View style={{ flexDirection: 'row', gap: 16, marginHorizontal: edge.text, marginTop: 8 }}>
            <KeyItem label="a friend is in it"><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /></KeyItem>
            <KeyItem label="friends of friends"><View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: c.ink, borderStyle: 'dotted' }} /></KeyItem>
            <KeyItem label="on"><View style={{ width: 10, height: 10, backgroundColor: c.on }} /></KeyItem>
          </View>
        </>
      )}
    </Screen>
  );
}

function KeyItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {children}<T kind="label" soft>{label}</T>
    </View>
  );
}

function MenuIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 16, gap: 4 }}>
      {[0, 1, 2].map((i) => <View key={i} style={{ height: 1.5, backgroundColor: color }} />)}
    </View>
  );
}
