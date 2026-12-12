// The database says "no" with a short code (raise exception 'full'). This turns a code into the
// plain, lowercase sentence the app shows, and pulls out anything the screen needs to act on.

export type CurrantError =
  | { code: 'busy'; jamId: string; text: string } // you're already in another jam that day
  | { code: string; text: string };

const TEXT: Record<string, string> = {
  not_signed_in: 'sign in first.',
  finish_profile: 'add your name first.',
  set_area: 'pick where your jam shows on the map.',
  friends_only: 'you can invite your friends. send the link to anyone else.',
  not_in_jam: 'join the jam first.',
  not_found: 'this jam is gone, or you can’t see it.',
  full: 'it’s full.',
  already_in: 'you’re already in.',
  pick_instrument: 'pick what you’re bringing.',
  bad_role: 'pick play or listen.',
  bad_time: 'that time doesn’t work. pick a start in the future and an end after it.',
  not_forming: 'this jam isn’t looking for that anymore.',
  not_on: 'this jam isn’t on.',
  not_on_yet: 'the address unlocks once the jam is on.',
  not_open: 'this jam is invite only.',
  no_place: 'set a place first.',
  needs_no_place: 'this jam doesn’t need a place.',
  not_offered: 'that place isn’t offered here anymore.',
  not_your_place: 'that isn’t your place.',
  use_add_public_spot: 'add it as a public spot instead.',
  starter_only: 'only the person who started it can do that.',
  host_only: 'only the host can do that.',
  starter_or_host_only: 'only the starter or the host can do that.',
  cannot_remove: 'you can’t remove them.',
  not_yourself: 'that’s you.',
  busy: 'you’re already in a jam then. leave it first, or switch.',
};

const FALLBACK = 'something went wrong. try again.';

/** Turn whatever Supabase returned into a code + sentence. Unknown codes get the fallback text. */
export function readError(err: unknown): CurrantError {
  const message =
    typeof err === 'string' ? err : ((err as { message?: string } | null)?.message ?? '');
  const busy = /^busy:([0-9a-f-]{36})$/i.exec(message.trim());
  if (busy) return { code: 'busy', jamId: busy[1], text: TEXT.busy };
  const code = message.trim();
  if (code in TEXT) return { code, text: TEXT[code] };
  if (/network|fetch|timed? ?out/i.test(code)) return { code: 'offline', text: 'no connection. try again.' };
  return { code: 'unknown', text: FALLBACK };
}

export class CurrantFail extends Error {
  readonly info: CurrantError;
  constructor(info: CurrantError) {
    super(info.text);
    this.info = info;
  }
}
