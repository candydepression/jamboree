// Who is signed in, and whether they've finished sign-up (a name). Drives which screens are open.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { nextSignUpStep } from './auth';
import { db } from './client';

type S = { ready: boolean; me: string | null; needsName: boolean; refresh: () => Promise<void> };
const Ctx = createContext<S>({ ready: false, me: null, needsName: false, refresh: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [needsName, setNeedsName] = useState(false);
  // Whose sign-up state we last checked ('' = nobody signed in). Ready once it matches who's here.
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const me = session?.user.id ?? null;
  const refresh = useCallback(async () => {
    let need = false;
    if (me) { try { need = (await nextSignUpStep(me)) === 'name'; } catch { need = true; } }
    setNeedsName(need);
    setCheckedFor(me ?? '');
  }, [me]);

  useEffect(() => {
    if (session === undefined) return;
    let live = true;
    const who = session?.user.id ?? null;
    const check = who
      ? nextSignUpStep(who).then((s) => s === 'name').catch(() => true)
      : Promise.resolve(false);
    check.then((need) => {
      if (!live) return;
      setNeedsName(need);
      setCheckedFor(who ?? '');
    });
    return () => { live = false; };
  }, [session]);

  return (
    <Ctx.Provider value={{ ready: session !== undefined && checkedFor === (me ?? ''), me, needsName, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export const useSession = () => useContext(Ctx);
