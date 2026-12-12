import { describe, expect, it } from 'vitest';

import type { MapJam } from './api';
import { needsText, statusLine, toPin, week, whenWord, yourJamStep } from './home';

const jam = (o: Partial<MapJam>): MapJam => ({
  jam_id: 'j', what: 'groove, anything', status: 'forming', starts_at: '2026-12-12T03:30:00Z', end_at: '2026-12-12T06:30:00Z',
  fizzles_at: '2026-12-12T04:00:00Z', lat: 47.6, lng: -122.3, area: 'capitol hill', players: 1, listeners: 0,
  needs: [], friend_in_it: false, you_are_in: false, has_place: false, friends: [], ...o,
});
// Fri Dec 11 2026, 6 pm in Seattle
const now = new Date('2026-12-12T02:00:00Z');

describe('home', () => {
  it('builds tonight + 6 days and files jams by Seattle day', () => {
    const w = week([jam({}), jam({ jam_id: 'k', starts_at: '2026-12-13T03:00:00Z' })], now);
    expect(w.map((d) => d.word)).toEqual(['tonight', 'sat', 'sun', 'mon', 'tue', 'wed', 'thu']);
    expect(w[0].date).toBe(11);
    expect(w[0].jams).toHaveLength(1);
    expect(w[1].jams.map((j) => j.jam_id)).toEqual(['k']);
    expect(whenWord(1, w[1])).toBe('tomorrow');
    expect(whenWord(2, w[2])).toBe('on sun');
  });

  it('leads with friends, then counts', () => {
    const d = { key: 'x', word: 'tonight', date: 11, jams: [
      jam({ friends: ['Jo'] }), jam({ friends: ['Ana', 'Jo'], status: 'on' }), jam({}), jam({}),
    ] };
    expect(statusLine(d, 'tonight')).toBe('Jo and Ana are up for playing tonight. 4 jams, 1 is on.');
    expect(statusLine({ ...d, jams: [jam({})] }, 'on sat')).toBe('1 jam on sat.');
    expect(statusLine({ ...d, jams: [jam({ status: 'on' })] }, 'tonight')).toBe('1 jam tonight, 1 is on.');
  });

  it('pins say what the jam is at', () => {
    const needs = [{ instrument: 'bass', spots: 1, filled: 0 }, { instrument: 'keys', spots: 1, filled: 1 }];
    expect(needsText(jam({ needs }))).toBe('needs bass');
    expect(toPin(jam({ needs, friend_in_it: true }))).toMatchObject({ line: '7:30 pm · needs bass', kind: 'friend' });
    expect(toPin(jam({ status: 'on' }))).toMatchObject({ line: 'on · 7:30 pm', kind: 'on' });
    expect(toPin(jam({ players: 3 })).kind).toBe('fof');
  });

  it('your jam bar names the step', () => {
    expect(yourJamStep(jam({ players: 1, has_place: true }))).toBe('step 1, forming');
    expect(yourJamStep(jam({ players: 2 }))).toBe('step 2, place');
    expect(yourJamStep(jam({ players: 2, has_place: true }))).toBe('step 3, on');
  });
});
