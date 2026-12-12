// Sign-up 1 of 3: your number. The first screen in the app.
import { router } from 'expo-router';
import { useState } from 'react';

import { isTestBuild, sendCode, signInAsTestPerson, testPeople, usPhone } from '@/currant/auth';
import { CurrantFail } from '@/currant/errors';
import { Field, Link, Main, Question, Screen, Section, Steps, T, TopBar, Warn } from '@/currant/ui/parts';

export default function Phone() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const phone = usPhone(typed);

  async function go() {
    if (!phone) { setBad('that isn’t a us mobile number.'); return; }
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
      bottom={<Main label="text me a code" onPress={go} busy={busy} disabled={!typed.trim()} opens />}>
      <Steps at={1} of={3} />
      <Question sub="currant helps you get a jam together with friends. it starts with a text code. nobody else sees your number.">
        your number?
      </Question>
      {bad ? <Warn lead="that didn’t work." >{bad}</Warn> : null}
      <Section tab="phone" top={bad ? 0 : 16}>
        <Field label="mobile number" big prefix="+1" value={typed} onChangeText={setTyped} keyboardType="phone-pad"
          textContentType="telephoneNumber" autoComplete="tel" autoFocus placeholder="206 555 0143"
          onSubmitEditing={go} />
      </Section>
      <T soft style={{ paddingHorizontal: 24 }}>by going on you agree to the house rules and privacy.</T>
      {isTestBuild ? (
        <Section tab="test build only" top={32}>
          <T soft style={{ paddingHorizontal: 24, paddingTop: 12 }}>texting isn’t set up yet. step in as a made-up person:</T>
          {testPeople.map((who) => (
            <Link key={who} label={`sign in as ${who}`} onPress={() => {
              setBad(null);
              signInAsTestPerson(who).then(() => router.replace('/')).catch((e) =>
                setBad(e instanceof CurrantFail ? e.info.text : 'something went wrong. try again.'));
            }} />
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}
