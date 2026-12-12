// Sign-up 2 of 3: the six-digit text code.
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { checkCode, sendCode, showPhone } from '@/currant/auth';
import { useSession } from '@/currant/session';
import { Link, Main, Question, Screen, Steps, T, TopBar, Warn } from '@/currant/ui/parts';
import { edge, type, useInk } from '@/currant/ui/tokens';

export default function Code() {
  const c = useInk();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { refresh } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [resent, setResent] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  async function go(value = code) {
    if (value.length !== 6) return;
    setBusy(true); setWrong(false);
    try { await checkCode(phone, value); await refresh(); }
    catch { setWrong(true); }
    finally { setBusy(false); }
  }

  return (
    <Screen top={<TopBar back="back" kind="sign up · 2 of 3" />}
      bottom={<Main label="check the code" onPress={() => go()} busy={busy} disabled={code.length !== 6} />}>
      <Steps at={2} of={3} />
      <Question sub={`sent to ${showPhone(phone ?? '').replace(/^\+1 /, '')}.`}>the code?</Question>
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel="text code"
        style={{ flexDirection: 'row', gap: 8, paddingHorizontal: edge.box, marginBottom: 16 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 56, borderWidth: i === code.length ? 2 : 1, borderColor: c.ink,
            backgroundColor: c.field, alignItems: 'center', justifyContent: 'center' }}>
            <T kind="count" style={wrong ? { textDecorationLine: 'line-through' } : undefined}>{code[i] ?? ''}</T>
          </View>
        ))}
      </Pressable>
      <TextInput ref={input} value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode"
        autoComplete="sms-otp" maxLength={6} caretHidden
        onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); setWrong(false); if (d.length === 6) go(d); }}
        style={[type.body, { position: 'absolute', opacity: 0, height: 1, width: 1 }]} />
      {wrong ? <Warn lead="that code didn’t work.">check the newest text, or get a new one.</Warn> : null}
      <Link label={resent ? 'sent again' : 'text it again'} onPress={async () => { await sendCode(phone); setResent(true); }} />
    </Screen>
  );
}
