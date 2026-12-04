// Sends waiting pushes. The database wakes this function every 10 seconds when something is
// waiting (private.kick_send_push); it claims a batch, hands it to Expo's push service (free),
// and reports back what went, what failed, and which phones no longer exist.
// Expo then delivers through Apple and Google.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Claimed = { id: number; body: string; quiet: boolean; jam_id: string | null; kind: string; tokens: string[] };
type Ticket = { status: 'ok' | 'error'; message?: string; details?: { error?: string } };

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH = 100; // Expo accepts up to 100 messages per request

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data, error } = await db.rpc('claim_pushes', { p_limit: 200 });
  if (error) return new Response(error.message, { status: 500 });
  const pushes = (data ?? []) as Claimed[];
  if (pushes.length === 0) return Response.json({ sent: 0 });

  // One Expo message per device; remember which push and token each one belongs to.
  const messages = pushes.flatMap((p) =>
    p.tokens.map((to) => ({
      push: p.id,
      to,
      body: p.body,
      sound: p.quiet ? undefined : 'default',
      data: { jam_id: p.jam_id, kind: p.kind },
    })),
  );

  const delivered = new Set<number>();
  const failed = new Set<number>();
  const dead: string[] = [];
  let lastError: string | null = null;

  for (let i = 0; i < messages.length; i += EXPO_BATCH) {
    const chunk = messages.slice(i, i + EXPO_BATCH);
    try {
      const res = await fetch(EXPO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(chunk.map(({ push: _push, ...m }) => m)),
      });
      if (!res.ok) throw new Error(`expo ${res.status}`);
      const tickets = ((await res.json()).data ?? []) as Ticket[];
      chunk.forEach((m, k) => {
        const t = tickets[k];
        if (t?.status === 'ok') delivered.add(m.push);
        else if (t?.details?.error === 'DeviceNotRegistered') dead.push(m.to);
        else {
          failed.add(m.push);
          lastError = t?.message ?? 'no ticket';
        }
      });
    } catch (e) {
      chunk.forEach((m) => failed.add(m.push));
      lastError = String(e);
    }
  }

  // A push counts as sent if it reached at least one of the person's phones.
  for (const id of delivered) failed.delete(id);
  // Pushes whose only phones are gone: nothing to retry.
  for (const p of pushes) if (!delivered.has(p.id) && !failed.has(p.id)) delivered.add(p.id);

  const { error: finishError } = await db.rpc('finish_pushes', {
    p_sent: [...delivered],
    p_failed: [...failed],
    p_error: lastError,
    p_dead_tokens: dead,
  });
  if (finishError) return new Response(finishError.message, { status: 500 });
  return Response.json({ sent: delivered.size, failed: failed.size, dead_devices: dead.length });
});
