// Sign-up 3 of 3: your name (shown as typed) and birth year (private, only ever turned into "21+").
import { useState } from 'react';

import { okBirthYear, saveNameAndYear } from '@/currant/auth';
import { CurrantFail } from '@/currant/errors';
import { useSession } from '@/currant/session';
import { BigWord, Button, Field, Screen, Steps, TopBar, Warn } from '@/currant/ui/parts';

export default function Name() {
  const { me, refresh } = useSession();
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const y = year ? Number(year) : null;
  const ready = name.trim().length > 0 && (y === null || okBirthYear(y));

  async function go() {
    if (!me || !ready) return;
    setBusy(true); setBad(null);
    try { await saveNameAndYear(me, name, y); await refresh(); }
    catch (e) { setBad(e instanceof CurrantFail ? e.info.text : 'something went wrong. try again.'); }
    finally { setBusy(false); }
  }

  return (
    <Screen top={<TopBar kind="sign up · 3 of 3" />}
      bottom={<Button wide main label="start" onPress={go} busy={busy} disabled={!ready} />}>
      <Steps at={3} of={3} />
      <BigWord>who are you?</BigWord>
      {bad ? <Warn lead="that didn’t save.">{bad}</Warn> : null}
      <Field label="your name" hint="shown to people you play with" value={name} onChangeText={setName}
        autoFocus autoCapitalize="words" textContentType="givenName" maxLength={40} />
      <Field label="birth year" hint={year && y !== null && !okBirthYear(y) ? 'that year doesn’t look right' : 'private. never shown to anyone'}
        value={year} onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad"
        maxLength={4} placeholder="1994" onSubmitEditing={go} />
    </Screen>
  );
}
