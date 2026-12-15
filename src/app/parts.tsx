// Every part on one page, to check against docs/look/rulebook/6-Parts.png. Development and test
// builds only. Made-up names here are samples; they never ship as facts.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isTestBuild } from '@/currant/auth';
import {
  Big, CountLine, DateRow, Fact, Field, Gap, JamRow, Line, Main, MapLabel, Message, Name, NotYet, Notice, Page,
  Pair, PickRow, Row, SheetBody, Spot, Steps, ThreeWay, TopBar, Txt, Week,
} from '@/currant/ui/parts';

const H = ({ children }: { children: string }) => (<><Gap n={4} /><Txt kind="bold">{children}</Txt><Gap /></>);
const noop = () => {};

export default function Parts() {
  const [day, setDay] = useState(0);
  const [pick, setPick] = useState(0);
  const [push, setPush] = useState<'ping' | 'quiet' | 'off'>('ping');
  if (!__DEV__ && !isTestBuild) return <Redirect href="/" />;
  const days = ['today', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((w, i) => ({ key: w, word: w, date: 14 + i, full: [0, 1, 3, 4].includes(i) }));
  return (
    <Page top={<TopBar back="home" action="leave" onAction={noop} />}>
      <Name>the parts</Name>
      <Line soft>every part, at real size. screens only arrange these.</Line>

      <H>big line</H>
      <Big>8:00</Big>
      <Name>groove, anything</Name>
      <Line>tonight, around capitol hill</Line>

      <H>week</H>
      <Week days={days} chosen={day} onPick={setDay} />

      <H>count line</H>
      <CountLine count="3 jams." on="1 is on" action="see the map" onAction={noop} />

      <H>jam in a list</H>
      <View>
        <JamRow time="8:00" name="groove, anything" area="capitol hill" count="3 in" need="needs bass, keys" onPress={noop} />
        <JamRow time="8:30" name="standards at the garage" area="ballard" count="5 in" need="come listen" on onPress={noop} />
        <JamRow time="7:30" name="bring a tune" area="wallingford" count="3 in" need="needs keys" yours onPress={noop} />
        <JamRow time="9:00" name="slow blues" area="fremont" over onPress={noop} />
      </View>

      <H>map label</H>
      <View style={{ flexDirection: 'row', gap: 13 }}>
        <MapLabel time="8:30, on" need="come listen" on />
        <MapLabel time="9:00" need="needs drums, sax" />
      </View>

      <H>steps</H>
      <Steps at="forming" />
      <Gap />
      <Steps at="place" />

      <H>lineup</H>
      <View>
        <Spot instrument="drums" who="maya" onPress={noop} />
        <Spot instrument="keys" you />
        <Spot instrument="bass" open onInvite={noop} />
        <Spot instrument="listening" open />
      </View>

      <H>facts</H>
      <View><Fact label="plays">drums</Fact><Fact label="area">fremont</Fact></View>

      <H>date in a series</H>
      <View>
        <DateRow day="tue" date="dec 15" status="in" text="4 in" onSkip={noop} />
        <DateRow day="tue" date="dec 22" status="later" text="shows up dec 15" onSkip={noop} />
        <DateRow day="tue" date="dec 29" status="skipped" text="skipped" />
      </View>

      <H>message</H>
      <View>
        <Message who="jo">anyone have a spare amp?</Message>
        <Message who="maya">i can bring the small one. it’s loud enough.</Message>
      </View>

      <H>notice</H>
      <Notice lead="don’t go to nora’s basement.">it’s off for tonight. jo is looking for a new place.</Notice>

      <H>row</H>
      <View>
        <Row title="sam’s basement" detail="fremont, up to 6 players" action="pick" onAction={noop} />
        <Row title="my places" onPress={noop} />
        <Row you title="your jam, 8:00" right="groove, anything" onPress={noop} />
      </View>

      <H>pick one</H>
      <View>
        {['every thursday', 'every other thursday', 'third thursday of the month'].map((t, i) => (
          <PickRow key={t} title={t} picked={pick === i} onPress={() => setPick(i)} />
        ))}
      </View>

      <H>field</H>
      <Field label="name" value="Sido" onChangeText={noop} />
      <Field label="phone number" placeholder="206 555 0142" error="that isn’t a us mobile number." errorText="check it and try again." />

      <H>three-way switch</H>
      <ThreeWay name="a new message" value={push} onChange={setPush} />

      <H>one button</H>
      <Main label="i’m down to play" onPress={noop} />

      <H>two buttons</H>
      <Pair second={{ label: 'find a jam', onPress: noop }} main={{ label: 'make a jam', onPress: noop }} />

      <H>two long buttons</H>
      <Pair second={{ label: 'keep the jam', onPress: noop }} main={{ label: 'close this jam for everyone', onPress: noop }} />

      <H>busy</H>
      <Main label="send" busy="sending" onPress={noop} />

      <H>not yet</H>
      <NotYet label="we’re on" reason="it needs a place first." />

      <H>sheet</H>
      <View style={{ marginLeft: -13 }}>
        <SheetBody question="skip tue, dec 15?" line="4 people are in, and each gets a push.">
          <Pair second={{ label: 'keep it', onPress: noop }} main={{ label: 'skip this date', onPress: noop }} />
        </SheetBody>
      </View>
    </Page>
  );
}
