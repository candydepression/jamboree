import { describe, expect, it } from 'vitest';

import type { MapJam } from './api';
import { bigWord, countWords, dayLabel, emptyLine, friendsOn, peopleLine, needWords, stripWord, toPin, week } from './home';

const jam = (o: Partial<MapJam>): MapJam => ({
  jam_id: 'j', what: 'groove, anything', status: 'forming', starts_at: '2026-12-12T03:30:00Z', end_at: '2026-12-12T06:30:00Z',
  fizzles_at: '2026-12-12T04:00:00Z', lat: 47.6, lng: -122.3, area: 'capitol hill', players: 1, listeners: 0,
  needs: [], friend_in_it: false, you_are_in: false, has_place: false, friends: [], reach: 'fof',
  series_id: null, repeats: null, ...o,
});
// Fri Dec 11 2026, 6 pm in Seattle
const now = new Date('2026-12-12T02:00:00Z');

describe('home', () => {
  it('builds tonight + 6 days and files jams by Seattle day', () => {
    const w = week([jam({}), jam({ jam_id: 'k', starts_at: '2026-12-13T03:00:00Z' })], now);
    expect(w.map((d) => d.word)).toEqual(['tonight', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday']);
    expect(w[0].wd).toBe('friday');
    expect(w[0].date).toBe(11);
    expect(w[0].jams).toHaveLength(1);
    expect(w[1].jams.map((j) => j.jam_id)).toEqual(['k']);
    expect(dayLabel(w[0], 0)).toBe('tonight, friday dec 11');
    expect(dayLabel(w[1], 1)).toBe('saturday, dec 12');
    expect([0, 1, 2].map((i) => bigWord(w[i], i))).toEqual(['tonight', 'tomorrow', 'sunday']);
    expect([0, 1].map((i) => stripWord(w[i], i))).toEqual(['today', 'saturday']);
  });

  it('counts, with on said separately', () => {
    const w = week([jam({ friends: ['Jo'] }), jam({ friends: ['Ana', 'Jo'], status: 'on' }), jam({})], now);
    expect(friendsOn(w[0])).toEqual(['Jo', 'Ana']);
    expect(countWords(w[0])).toEqual({ count: '3 jams.', on: '1 is on' });
    expect(countWords(w[1])).toEqual({ count: '0 jams.', on: null });
  });

  it('says which days do have jams', () => {
    const w = week([jam({ starts_at: '2026-12-13T03:00:00Z' }), jam({ starts_at: '2026-12-15T03:00:00Z' })], now);
    expect(emptyLine(w, 0)).toBe('no jams tonight. try saturday or monday.');
    expect(emptyLine(week([], now), 0)).toBe('no jams this week yet.');
  });

  it('the people line stays one line', () => {
    expect(peopleLine([])).toBe('');
    expect(peopleLine(['jo'])).toBe('jo is up for playing.');
    expect(peopleLine(['jo', 'maya', 'ana', 'lee', 'sam'])).toBe('jo, maya and 3 more are up for playing.');
  });

  it('a jam row says what it needs', () => {
    const needs = [{ instrument: 'bass', filled: 0 }, { instrument: 'keys', filled: 1 }, { instrument: 'sax', filled: 0 }];
    expect(needWords(jam({ needs }))).toBe('needs bass, sax');
    expect(needWords(jam({ has_place: false }))).toBe('needs a place');
    expect(needWords(jam({ has_place: true }))).toBeUndefined();
    expect(needWords(jam({ status: 'on' }))).toBe('come listen');
  });

  it('map labels: time, then the need', () => {
    expect(toPin(jam({ has_place: true, players: 3 }))).toMatchObject({ time: '7:30', need: '3 in', on: false });
    expect(toPin(jam({ status: 'on' }))).toMatchObject({ time: '7:30, on', on: true });
  });
});
