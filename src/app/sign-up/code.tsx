// Sign-up 2 of 3: the six-digit text code.
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { checkCode, sendCode, showPhone } from '@/currant/auth';
import { useSession } from '@/currant/session';
import { BigWord, Button, Gap, Screen, Steps, T, Tag, TopBar, Warn, useWidth } from '@/currant/ui/parts';
import { edge, ink, sq, type } from '@/currant/ui/tokens';

export default function Code() {
  const width = useWidth();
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

  // Six blanks on the grid, 2 squares apart, each an underline like a filled-in form.
  const cell = Math.floor((width - sq(1) * 5) / 6);
  return (
    <Screen top={<TopBar back="back" kind="sign up · 2 of 3" />}
      bottom={<Button wide main label="check the code" onPress={() => go()} busy={busy} disabled={code.length !== 6} />}>
      <Steps at={2} of={3} />
      <BigWord line={`sent to ${showPhone(phone ?? '').replace(/^\+1 /, '')}`}>the code?</BigWord>
      {wrong ? <Warn lead="that code didn’t work.">check the newest text, or get a new one.</Warn> : null}
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel={`text code, ${code.length} of 6 typed`}
        style={{ marginLeft: edge.left, width, flexDirection: 'row', gap: sq(1) }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ width: cell, height: sq(4), justifyContent: 'flex-end', alignItems: 'center',
            borderBottomWidth: i === code.length ? 3 : 1, borderBottomColor: ink.sage }}>
            <T kind="name" style={wrong ? { textDecorationLine: 'line-through' } : undefined}>{code[i] ?? ''}</T>
          </View>
        ))}
      </Pressable>
      <TextInput ref={input} value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode"
        autoComplete="sms-otp" maxLength={6} caretHidden
        onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); setWrong(false); if (d.length === 6) go(d); }}
        style={[type.text, { position: 'absolute', opacity: 0, height: 1, width: 1 }]} />
      <Gap n={2} />
      <View style={{ marginLeft: edge.left }}>
        <Tag label={resent ? 'sent again' : 'text it again'} done={resent} onPress={async () => { await sendCode(phone); setResent(true); }} />
      </View>
    </Screen>
  );
}
