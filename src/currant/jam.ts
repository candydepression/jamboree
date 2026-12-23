// The shapes the jam screens read (from jam_page and map_jams), plus the rules the screens derive.
import type { Enum, Json } from './database.types';

export type Person = { id: string; name: string };

export type LineupRow = {
  user_id: string;
  name: string;
  role: Enum<'member_role'>;
  instrument: string | null;
  joined_at: string;
  friend: boolean;
};

/** Who's needed: a nudge, never a count. filled = how many in it play that (0 = "no bass yet"). */
export type Need = { instrument_id: number; instrument: string; filled: number };

export type Offer = {
  place_id: string;
  place: string;
  kind: Enum<'place_kind'>;
  area: string | null;
  house_rules: Json;
  offered_by: string;
};

export type JamPage =
  | { removed: true; what: string }
  | {
      removed?: undefined;
      id: string;
      what: string;
      words: string | null;
      status: Enum<'jam_status'>;
      starts_at: string;
      end_at: string;
      fizzles_at: string;
      ended_at: string | null;
      area: string;
      reach: Enum<'reach'>;
      spreads: boolean;
      invite_token: string | null;
      /** How many asks went out. The starter only. */
      asks_sent?: number | null;
      step: 1 | 2 | 3;
      starter: Person | null;
      you: {
        role: Enum<'member_role'>;
        instrument_id: number | null;
        is_starter: boolean;
        is_host: boolean | null;
      } | null;
      place: {
        id: string;
        name: string;
        kind: Enum<'place_kind'>;
        house_rules: Json;
        host: Person | null;
        max_players: number | null;
        max_listeners: number | null;
        max_total: number | null;
      } | null;
      lineup: LineupRow[];
      needs: Need[];
      offers: Offer[] | null;
    };

export type OpenJamPage = Exclude<JamPage, { removed: true }>;

/** Players count the starter (who plays) and players, not listeners. */
export const players = (j: OpenJamPage) => j.lineup.filter((m) => m.role !== 'listener');
export const listeners = (j: OpenJamPage) => j.lineup.filter((m) => m.role === 'listener');

/** Forming is done once this many players are in (Sido, Dec 3). */
export const FORMING_DONE_AT = 2;

export type Tracker = {
  /** The step the jam is waiting on now: 1 forming, 2 place, 3 on. 4 = all done (it's on). */
  now: 1 | 2 | 3 | 4;
  done: { forming: boolean; place: boolean; on: boolean };
};

/**
 * The numbered tracker (decided Dec 3): 1 forming, 2 place, 3 on; done is crossed out, now is pink.
 * A place can be set before the jam has enough players, so each step is judged on its own and
 * "now" is the first one not done.
 */
export function tracker(j: OpenJamPage): Tracker {
  const done = {
    forming: players(j).length >= FORMING_DONE_AT || j.status === 'on',
    place: j.place !== null,
    on: j.status === 'on',
  };
  const now = !done.forming ? 1 : !done.place ? 2 : !done.on ? 3 : 4;
  return { now, done };
}

/** What's still missing: needed instruments nobody in it plays yet ("no bass yet"). A nudge only. */
export function openSpots(j: OpenJamPage): { instrument: string; instrument_id: number }[] {
  return j.needs
    .filter((n) => n.filled === 0)
    .map((n) => ({ instrument: n.instrument, instrument_id: n.instrument_id }));
}

/** Jams that are over: nothing to join, nothing to change. */
export const isOver = (status: Enum<'jam_status'>) =>
  status === 'wrapped' || status === 'fizzled' || status === 'closed';
