// Sign-up 1 of 3: your number. The first screen in the app (no browsing before sign-up, Dec 1).
// Drawing: docs/look/pages/01-SignUp.jpg
import { router } from 'expo-router';
import { useState } from 'react';

import { isTestBuild, sendCode, signInAsTestPerson, testPeople, usPhone } from '@/currant/auth';
import { CurrantFail } from '@/currant/errors';
import { Big, Field, Gap, Line, Main, Name, Page, Row, TopBar } from '@/currant/ui/parts';

export default function Phone() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<{ lead: string; rest: string } | null>(null);

  async function go() {
    const phone = usPhone(typed);
    if (!phone) { setBad({ lead: 'that isn’t a us mobile number.', rest: 'check it and try again.' }); return; }
    setBusy(true); setBad(null);
    try {
      await sendCode(phone);
      router.push({ pathname: '/sign-up/code', params: { phone } });
    } catch (e) {
      setBad({ lead: 'that didn’t work.', rest: e instanceof CurrantFail ? e.info.text : 'try again in a minute.' });
    } finally { setBusy(false); }
  }

  return (
    <Page top={<TopBar />} bottom={<Main label="text me a code" busy={busy ? 'sending' : undefined} onPress={go} />}>
      <Big>currant</Big>
      <Gap />
      <Name>play music with other people.</Name>
      <Gap n={4} />
      <Field label="your phone number" value={typed} onChangeText={(t) => { setTyped(t); setBad(null); }}
        keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" placeholder="206 555 0142"
        onSubmitEditing={go} error={bad?.lead} errorText={bad?.rest} />
      <Gap />
      <Line>we’ll text you a code. by going on you agree to the house rules and privacy.</Line>
      {isTestBuild ? (
        <>
          <Gap n={4} />
          <Line>test build only. texting isn’t set up yet, so step in as a made-up person:</Line>
          <Gap />
          {testPeople.map((who) => (
            <Row key={who} title={`sign in as ${who}`} onPress={() => {
              setBad(null);
              signInAsTestPerson(who).then(() => router.replace('/')).catch((e) =>
                setBad({ lead: 'that didn’t work.', rest: e instanceof CurrantFail ? e.info.text : 'try again in a minute.' }));
            }} />
          ))}
        </>
      ) : null}
    </Page>
  );
}
