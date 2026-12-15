// Sign-up 2 of 3: the six-digit text code. Drawing: docs/look/pages/02-SignUpCode.jpg (wrong-code state).
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { checkCode, sendCode } from '@/currant/auth';
import { useSession } from '@/currant/session';
import { Field, Gap, Link, Main, Name, Page, Txt, TopBar } from '@/currant/ui/parts';

export default function Code() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { refresh } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<{ lead: string; rest: string } | null>(null);
  const [resent, setResent] = useState(false);

  async function go(value = code) {
    if (value.length !== 6) { setBad({ lead: 'the code is 6 numbers.', rest: 'check the text and type all of them.' }); return; }
    setBusy(true); setBad(null);
    try { await checkCode(phone, value); await refresh(); }
    catch { setBad({ lead: 'that code didn’t work.', rest: 'check the text, or get a new one.' }); }
    finally { setBusy(false); }
  }

  return (
    <Page top={<TopBar back="phone number" count="2 of 3" />}
      bottom={<Main label="next" busy={busy ? 'checking' : undefined} onPress={() => go()} />}>
      <Name>what code did we text you?</Name>
      <Gap />
      <Field label="code" value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode"
        autoComplete="sms-otp" maxLength={6} error={bad?.lead} errorText={bad?.rest}
        onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); setBad(null); if (d.length === 6) go(d); }} />
      <Gap />
      {resent ? <Txt soft>sent again.</Txt>
        : <Link onPress={async () => { setBad(null); await sendCode(phone); setResent(true); }}>text me a new code</Link>}
    </Page>
  );
}
