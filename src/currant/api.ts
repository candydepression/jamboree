// Every action the app takes, one function each. Writes go through the database's action functions
// (the rules live there); reads that are plain lists use tables guarded by row-level security.
// Each function returns its value or throws CurrantFail with a plain sentence to show.
import { db } from './client';
import type { Database, Enum, Fn, Json, Row } from './database.types';
import { CurrantFail, readError } from './errors';
import type { JamPage } from './jam';

type Res<T> = { data: T | null; error: { message: string } | null };

function take<T>({ data, error }: Res<T>): T {
  if (error) throw new CurrantFail(readError(error));
  return data as T;
}

type FnName = keyof Database['public']['Functions'];

// Arguments are checked by the wrappers below; the call itself stays loose so optional SQL
// arguments can be sent as null.
const rpc = async (name: FnName, args?: Record<string, unknown>) =>
  take(await (db.rpc as unknown as (n: string, a?: object) => PromiseLike<Res<unknown>>)(name, args));

// --- jams ----------------------------------------------------------------------------------------

export type MapJam = Fn<'map_jams'>['Returns'][number];

export const mapJams = async (days = 7) => (await rpc('map_jams', { p_days: days })) as MapJam[];
export const hiddenJamCount = async () => (await rpc('hidden_jam_count')) as number;
export const jamPage = async (jam: string) => (await rpc('jam_page', { p_jam: jam })) as JamPage;

export type NewJam = {
  what: string;
  startsAt: Date;
  endsAt?: Date | null;
  instrumentId?: number | null;
  words?: string | null;
  /** Who's needed: a nudge, never a count. */
  needs?: { instrument_id: number }[];
  /** Who can see it. Empty = your usual. A home is never wider than friends of friends. */
  reach?: Enum<'reach'>;
  /** Open: the friends of anyone who joins can see it too. Closed: it stays at the reach. */
  spreads?: boolean;
  /** "at my place" or a public spot; empty = "need a place". */
  placeId?: string | null;
  /** Where it shows on the map before it has a place (from area_near, or picked from the list). */
  areaId?: number;
  /** Leave the jam you're already in that day (after the person said yes to "switch"). */
  switchFromBusy?: boolean;
};

export const createJam = async (j: NewJam) =>
  (await rpc('create_jam', {
    p_what: j.what,
    p_starts_at: j.startsAt.toISOString(),
    p_ends_at: j.endsAt?.toISOString() ?? null,
    p_instrument_id: j.instrumentId ?? null,
    p_words: j.words ?? null,
    p_needs: (j.needs ?? []) as Json,
    p_reach: j.reach ?? undefined,
    p_spreads: j.spreads ?? true,
    p_place: j.placeId ?? undefined,
    p_switch: j.switchFromBusy ?? false,
    p_area_id: j.areaId ?? undefined,
  })) as string;

/** The neighborhood for a location, without saving it (first make-a-jam asks the phone once). */
export const areaNear = async (lat: number, lng: number) =>
  (await rpc('area_near', { p_lat: lat, p_lng: lng })) as { id: number; name: string } | null;

/** Invite one of your friends to a jam you're in. They get a push. */
export const invitePerson = (jam: string, user: string, instrumentId?: number) =>
  rpc('invite_person', { p_jam: jam, p_user: user, p_instrument_id: instrumentId });

export type JamChanges = Partial<{
  what: string;
  words: string | null;
  starts_at: string;
  ends_at: string | null;
  reach: Enum<'reach'>;
  spreads: boolean;
  needs: { instrument_id: number }[];
}>;

/** "not this time" on an ask. */
export const passAsk = (jam: string) => rpc('pass_ask', { p_jam: jam });

export const editJam = (jam: string, changes: JamChanges) =>
  rpc('edit_jam', { p_jam: jam, p_changes: changes as Json });
export const closeJam = (jam: string) => rpc('close_jam', { p_jam: jam });
/** "give it more time": returns the new fizzle time. */
export const giveMoreTime = async (jam: string) => (await rpc('give_more_time', { p_jam: jam })) as string;
/** "still going": returns the new end time. */
export const stillGoing = async (jam: string) => (await rpc('still_going', { p_jam: jam })) as string;

export const joinJam = (
  jam: string,
  role: Exclude<Enum<'member_role'>, 'starter'>,
  opts: { instrumentId?: number | null; inviteToken?: string | null; switchFromBusy?: boolean } = {},
) =>
  rpc('join_jam', {
    p_jam: jam,
    p_role: role,
    p_instrument_id: opts.instrumentId ?? null,
    p_token: opts.inviteToken ?? null,
    p_switch: opts.switchFromBusy ?? false,
  });

export const leaveJam = (jam: string) => rpc('leave_jam', { p_jam: jam });
export const removeFromJam = (jam: string, user: string) => rpc('remove_from_jam', { p_jam: jam, p_user: user });

// --- places --------------------------------------------------------------------------------------

export type PlaceInput = {
  id?: string;
  name: string;
  kind: Exclude<Enum<'place_kind'>, 'public_spot'>;
  address: string;
  lat: number;
  lng: number;
  maxPlayers?: number | null;
  maxListeners?: number | null;
  maxTotal?: number | null;
  houseRules?: Json;
};

export const saveMyPlace = async (p: PlaceInput) =>
  (await rpc('save_my_place', {
    p_id: p.id ?? null,
    p_name: p.name,
    p_kind: p.kind,
    p_address: p.address,
    p_lat: p.lat,
    p_lng: p.lng,
    p_max_players: p.maxPlayers ?? null,
    p_max_listeners: p.maxListeners ?? null,
    p_max_total: p.maxTotal ?? null,
    p_house_rules: p.houseRules ?? {},
  })) as string;

export const addPublicSpot = async (s: { name: string; address: string; lat: number; lng: number }) =>
  (await rpc('add_public_spot', { p_name: s.name, p_address: s.address, p_lat: s.lat, p_lng: s.lng })) as string;

export const myPlaces = async (me: string) =>
  take(await db.from('places').select('*').eq('owner_id', me).order('created_at')) as Row<'places'>[];

export const offerPlace = (
  jam: string,
  place: string,
  opts: { role?: Enum<'member_role'> | null; instrumentId?: number | null; switchFromBusy?: boolean } = {},
) =>
  rpc('offer_place', {
    p_jam: jam,
    p_place: place,
    p_role: opts.role ?? null,
    p_instrument_id: opts.instrumentId ?? null,
    p_switch: opts.switchFromBusy ?? false,
  });

export const takeBackPlace = (jam: string, place: string) => rpc('take_back_place', { p_jam: jam, p_place: place });
export const setPlace = (jam: string, place: string) => rpc('set_place', { p_jam: jam, p_place: place });
export const goOn = (jam: string) => rpc('go_on', { p_jam: jam });

export type Address = Fn<'get_address'>['Returns'][number];
export const getAddress = async (jam: string) =>
  ((await rpc('get_address', { p_jam: jam })) as Address[])[0] ?? null;

// --- chat ----------------------------------------------------------------------------------------

export const chat = async (jam: string) =>
  take(
    await db.from('messages').select('*').eq('jam_id', jam).order('created_at', { ascending: true }).limit(500),
  ) as Row<'messages'>[];

export const sendMessage = async (jam: string, me: string, body: string) =>
  take(await db.from('messages').insert({ jam_id: jam, sender_id: me, body: body.trim() }).select().single());

// --- people --------------------------------------------------------------------------------------

export const instruments = async () =>
  take(await db.from('instruments').select('*').order('name')) as Row<'instruments'>[];
export const areas = async () => take(await db.from('areas').select('*').order('name')) as Row<'areas'>[];

export const requestFriend = async (user: string) =>
  (await rpc('request_friend', { p_user: user })) as Enum<'friend_status'>;
export const acceptFriend = (user: string) => rpc('accept_friend', { p_user: user });
export const removeFriend = (user: string) => rpc('remove_friend', { p_user: user });
export const friendSuggestions = async () =>
  (await rpc('friend_suggestions')) as Fn<'friend_suggestions'>['Returns'];
export const reportPerson = (user: string, reason: string, jam?: string | null) =>
  rpc('report_person', { p_user: user, p_reason: reason, p_jam: jam ?? null });

export const block = async (me: string, user: string) =>
  take(await db.from('blocks').insert({ blocker_id: me, blocked_id: user }));
export const unblock = async (me: string, user: string) =>
  take(await db.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', user));

export const savePushToken = (token: string, platform: 'ios' | 'android') =>
  rpc('save_push_token', { p_token: token, p_platform: platform });

export const sendFeedback = async (me: string, body: string, screen?: string, appVersion?: string) =>
  take(await db.from('feedback').insert({ user_id: me, body, screen: screen ?? null, app_version: appVersion ?? null }));
