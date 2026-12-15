// Sign-up 3 of 3: your name (shown as typed) and birth year (optional, private, only ever turned into
// "21+"). Drawing: docs/look/pages/03-SignUpName.jpg. No back word: the code is already used up.
import { useState } from 'react';

import { okBirthYear, saveNameAndYear } from '@/currant/auth';
import { CurrantFail } from '@/currant/errors';
import { useSession } from '@/currant/session';
import { Field, Gap, Line, Main, Name, Page, TopBar } from '@/currant/ui/parts';

export default function NameStep() {
  const { me, refresh } = useSession();
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<{ lead: string; rest: string } | null>(null);
  const y = year ? Number(year) : null;
  const badYear = year.length > 0 && (y === null || !okBirthYear(y));

  async function go() {
    if (!me) return;
    if (!name.trim()) { setBad({ lead: 'add your name.', rest: 'it’s what friends see.' }); return; }
    if (badYear) return;
    setBusy(true); setBad(null);
    try { await saveNameAndYear(me, name, y); await refresh(); }
    catch (e) { setBad({ lead: 'that didn’t save.', rest: e instanceof CurrantFail ? e.info.text : 'try again in a minute.' }); }
    finally { setBusy(false); }
  }

  return (
    <Page top={<TopBar count="3 of 3" />} bottom={<Main label="start" busy={busy ? 'saving' : undefined} onPress={go} />}>
      <Name>what should we call you?</Name>
      <Gap />
      <Field label="name" value={name} onChangeText={(t) => { setName(t); setBad(null); }}
        autoFocus autoCapitalize="words" textContentType="givenName" maxLength={40} />
      <Field label="birth year, only you see this" value={year} keyboardType="number-pad" maxLength={4}
        onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))} onSubmitEditing={go}
        error={badYear ? 'that year doesn’t look right.' : bad?.lead} errorText={badYear ? 'check it, or leave it empty.' : bad?.rest} />
      <Gap />
      <Line>friends see your name.</Line>
    </Page>
  );
}
