// What home and find show, worked out from the map rows: the week strip, the friends line, the count
// line, a jam row's two small boxes, and the map labels. Plain functions so they're easy to test.
// Words follow docs/look/CURRANT-LOOK.md ("Words"): lowercase, commas not middle dots.
import type { MapJam } from './api';
import type { Pin } from './map/html';
import { clock, dayKey, isMorning, ZONE } from './time';

export type Day = { key: string; word: string; wd: string; long: string; mon: string; date: number; jams: MapJam[] };

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: ZONE, ...o }).format(d).toLowerCase();

/** Tonight + the next 6 days, each with its jams (by start day in Seattle). */
export function week(jams: MapJam[], now = new Date()): Day[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getTime() + i * 86_400_000);
    const key = dayKey(d);
    const wd = fmt(d, { weekday: 'long' });
    return {
      key, wd, word: i === 0 ? 'tonight' : wd, long: fmt(d, { weekday: 'long' }), mon: fmt(d, { month: 'short' }),
      date: Number(fmt(d, { day: 'numeric' })), jams: jams.filter((j) => dayKey(j.starts_at) === key),
    };
  });
}

/** The big word on home: "tonight", "tomorrow", then the full day name ("thursday"). */
export function bigWord(day: Day, index: number): string {
  return index === 0 ? 'tonight' : index === 1 ? 'tomorrow' : day.long;
}

/** A day's box in the week strip: "today", then full day names. Never "tue". */
export function stripWord(day: Day, index: number): string {
  return index === 0 ? 'today' : day.long;
}

/** The day label above a group on find: "tonight, monday dec 14", then "tuesday, dec 15". Full day names only. */
export function dayLabel(day: Day, index: number): string {
  return index === 0 ? `tonight, ${day.long} ${day.mon} ${day.date}` : `${day.long}, ${day.mon} ${day.date}`;
}

/** Friends who are in that day's jams, in order, once each. Empty = leave the line out. */
export function friendsOn(day: Day): string[] {
  return [...new Set(day.jams.flatMap((j) => j.friends ?? []))];
}

/** "3 jams." and "1 is on" (null at zero). */
export function countWords(day: Day): { count: string; on: string | null } {
  const n = day.jams.length;
  const on = day.jams.filter((j) => j.status === 'on').length;
  return { count: `${n} ${n === 1 ? 'jam' : 'jams'}.`, on: on ? `${on} ${on === 1 ? 'is' : 'are'} on` : null };
}

function list(items: string[]) {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Nothing on the chosen day: say which days do have jams. */
export function emptyLine(days: Day[], chosen: number): string {
  // One line, always: the slot above the map never grows (Sido, 2026-12-14).
  const when = chosen === 0 ? 'tonight' : days[chosen].long;
  // Says which days do have jams, the next two at most, so it stays one line.
  const next = days.map((d, i) => ({ d, i })).filter(({ d, i }) => i !== chosen && d.jams.length).slice(0, 2)
    .map(({ d, i }) => (i === 0 ? 'tonight' : d.long));
  if (!next.length) return 'no jams this week yet.';
  return `no jams ${when}. try ${next.join(' or ')}.`;
}

/** The people line, one line: "jo is up for playing.", "jo and maya are…", "jo, maya and 3 more are…". */
export function peopleLine(friends: string[]): string {
  if (!friends.length) return '';
  if (friends.length === 1) return `${friends[0]} is up for playing.`;
  if (friends.length === 2) return `${friends[0]} and ${friends[1]} are up for playing.`;
  return `${friends[0]}, ${friends[1]} and ${friends.length - 2} more are up for playing.`;
}

type Need = { instrument: string; spots: number; filled: number };
const openNeeds = (j: MapJam) => ((j.needs as Need[] | null) ?? []).filter((x) => x.filled < x.spots).map((x) => x.instrument);

/** The empty box on a jam row: what it still needs. On jams: "come listen" (listener spots left
 *  isn't in map_jams yet, see docs/look "What the code and database do not have yet", 2). */
export function needWords(j: MapJam): string | undefined {
  if (j.status === 'on') return 'come listen';
  const open = openNeeds(j);
  if (open.length) return `needs ${list(open)}`.replace(' and ', ', ');
  if (!j.has_place) return 'needs a place';
  return undefined;
}

/** The line under a jam's name: its area, and "am" for a morning jam. */
export function areaLine(j: MapJam): string {
  return isMorning(j.starts_at) ? `${j.area}, ${clock(j.starts_at)} am` : j.area;
}

export const isOverStatus = (s: MapJam['status']) => s === 'fizzled' || s === 'closed';

export function toPin(j: MapJam): Pin {
  const on = j.status === 'on';
  return {
    id: j.jam_id, name: j.what, lat: j.lat, lng: j.lng, on, yours: j.you_are_in,
    time: on ? `${clock(j.starts_at)}, on` : clock(j.starts_at),
    need: needWords(j) ?? `${j.players} in`,
  };
}
