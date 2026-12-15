// What home shows, worked out from the map rows: the week strip, the people-first sentence,
// the pins, and the "your jam" bar. Plain functions so they're easy to test.
import type { MapJam } from './api';
import { FORMING_DONE_AT } from './jam';
import type { Pin } from './map/html';
import { dayKey, shortTime, ZONE } from './time';

export type Day = { key: string; word: string; date: number; jams: MapJam[] };

const weekday = (d: Date) =>
  new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'short' }).format(d).toLowerCase();
const dateNum = (d: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: ZONE, day: 'numeric' }).format(d));

/** Tonight + the next 6 days, each with its jams (by start day in Seattle). */
export function week(jams: MapJam[], now = new Date()): Day[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getTime() + i * 86_400_000);
    const key = dayKey(d);
    return { key, word: i === 0 ? 'tonight' : weekday(d), date: dateNum(d), jams: jams.filter((j) => dayKey(j.starts_at) === key) };
  });
}

/** "tonight", "tomorrow", or "on sat". */
export function whenWord(index: number, day: Day) {
  return index === 0 ? 'tonight' : index === 1 ? 'tomorrow' : `on ${day.word}`;
}

function names(list: string[]) {
  if (list.length <= 2) return list.join(' and ');
  if (list.length === 3) return `${list[0]}, ${list[1]} and ${list[2]}`;
  return `${list[0]}, ${list[1]} and ${list.length - 2} more`;
}

/** People first: "Jo and Ana are up for playing tonight. 4 jams, 1 is on." */
export function statusLine(day: Day, when: string): string {
  const friends = [...new Set(day.jams.flatMap((j) => j.friends ?? []))];
  const n = day.jams.length;
  const on = day.jams.filter((j) => j.status === 'on').length;
  const isOn = on ? `, ${on} ${on === 1 ? 'is' : 'are'} on` : '';
  const count = `${n} ${n === 1 ? 'jam' : 'jams'}${isOn}.`;
  if (!friends.length) return `${n} ${n === 1 ? 'jam' : 'jams'} ${when}${isOn}.`;
  return `${names(friends)} ${friends.length === 1 ? 'is' : 'are'} up for playing ${when}. ${count}`;
}

/** What a jam still needs, from its open spots: "needs bass, keys". */
export function needsText(j: MapJam): string | null {
  const needs = (j.needs as { instrument: string; spots: number; filled: number }[] | null) ?? [];
  const open = needs.filter((x) => x.filled < x.spots).map((x) => x.instrument);
  return open.length ? `needs ${open.join(', ')}` : null;
}

export function toPin(j: MapJam): Pin {
  const on = j.status === 'on';
  const line = on ? `on · ${shortTime(j.starts_at)}` : [shortTime(j.starts_at), needsText(j) ?? `${j.players} playing`].join(' · ');
  return {
    id: j.jam_id, name: j.what, line, lat: j.lat, lng: j.lng,
    kind: on ? 'on' : j.friend_in_it || j.you_are_in ? 'friend' : 'fof',
    size: Math.min(28, 10 + j.players * 3),
  };
}

/** The "your jam" bar: the step your jam is at, in the tracker's words (1 forming, 2 place, 3 on). */
export function yourJamStep(j: MapJam): string {
  if (j.status === 'on') return 'it’s on';
  if (j.players < FORMING_DONE_AT) return 'step 1, forming';
  return j.has_place ? 'step 3, on' : 'step 2, place';
}

/** The tint band under a jam: what it still needs, or who's playing. */
export function bandFor(j: MapJam): { label: string; text: string } {
  const needs = (j.needs as { instrument: string; spots: number; filled: number }[] | null) ?? [];
  const open = needs.filter((x) => x.filled < x.spots).map((x) => x.instrument);
  if (open.length) return { label: 'needs', text: open.join(', ') };
  if (!j.has_place && j.status !== 'on') return { label: 'needs', text: 'a place' };
  const listening = j.listeners ? ` · ${j.listeners} listening` : '';
  return { label: 'playing', text: `${j.players}${listening}` };
}

/** The key line under the big day word: "monday, dec 15 · 3 jams". */
export function dayLine(day: Day): string {
  const d = new Date(`${day.key}T12:00:00`);
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(d).toLowerCase();
  const mon = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' }).format(d).toLowerCase();
  const n = day.jams.length;
  return `${wd}, ${mon} ${day.date} · ${n} ${n === 1 ? 'jam' : 'jams'}`;
}
