// Sign-up 1 of 3: your number. The first screen in the app (no browsing before sign-up, Dec 1).
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isTestBuild, sendCode, signInAsTestPerson, testPeople, usPhone } from '@/currant/auth';
import { CurrantFail } from '@/currant/errors';
import { BigWord, Button, Field, Gap, Line, Screen, Steps, Tag, TopBar, Warn, Words } from '@/currant/ui/parts';
import { edge, sq } from '@/currant/ui/tokens';

export default function Phone() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const phone = usPhone(typed);

  async function go() {
    if (!phone) { setBad('that isn’t a us mobile number. check it and try again.'); return; }
    setBusy(true); setBad(null);
    try {
      await sendCode(phone);
      router.push({ pathname: '/sign-up/code', params: { phone } });
    } catch (e) {
      setBad(e instanceof CurrantFail ? e.info.text : 'something went wrong. try again.');
    } finally { setBusy(false); }
  }

  return (
    <Screen top={<TopBar kind="sign up · 1 of 3" />}
      bottom={<Button wide main label="text me a code" onPress={go} busy={busy} disabled={!typed.trim()} />}>
      <Steps at={1} of={3} />
      <BigWord>your number?</BigWord>
      <Words>currant helps you get a jam together with friends. it starts with a text code. nobody else sees your number.</Words>
      <Gap n={2} />
      {bad ? <Warn lead="that didn’t work.">{bad}</Warn> : null}
      <Field label="mobile number" prefix="+1" value={typed} onChangeText={setTyped} keyboardType="phone-pad"
        textContentType="telephoneNumber" autoComplete="tel" autoFocus placeholder="206 555 0143"
        onSubmitEditing={go} />
      <Gap />
      <Words soft>by going on you agree to the house rules and privacy.</Words>
      {isTestBuild ? (
        <>
          <Gap n={3} />
          <Line>test build only</Line>
          <Words soft>texting isn’t set up yet. step in as a made-up person:</Words>
          <View style={{ marginLeft: edge.left, marginTop: sq(1), flexDirection: 'row', flexWrap: 'wrap', gap: sq(1) }}>
            {testPeople.map((who) => (
              <Tag key={who} label={`sign in as ${who}`} onPress={() => {
                setBad(null);
                signInAsTestPerson(who).then(() => router.replace('/')).catch((e) =>
                  setBad(e instanceof CurrantFail ? e.info.text : 'something went wrong. try again.'));
              }} />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
