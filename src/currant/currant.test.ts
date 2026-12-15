/* eslint-disable import/first -- vi.mock must run before the imports it replaces */
import { describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({ db: {} }));

import { okBirthYear, showPhone, usPhone } from './auth';
import { readError } from './errors';
import { openSpots, tracker, type OpenJamPage } from './jam';
import { dayWord, fullTime, shortDate, shortTime } from './time';

describe('errors', () => {
  it('reads known codes as plain sentences', () => {
    expect(readError({ message: 'full' })).toEqual({ code: 'full', text: 'it’s full.' });
  });
  it('pulls the other jam out of busy', () => {
    const e = readError({ message: 'busy:6f1c2b9a-1111-4222-8333-944455556666' });
    expect(e).toMatchObject({ code: 'busy', jamId: '6f1c2b9a-1111-4222-8333-944455556666' });
  });
  it('never shows raw database text', () => {
    expect(readError({ message: 'duplicate key value violates unique constraint' }).text).toBe(
      'something went wrong. try again.',
    );
  });
});

describe('time', () => {
  // 2026-12-04 03:00 UTC = thu dec 3, 7:00 pm in Seattle
  const seven = '2026-12-04T03:00:00Z';
  it('writes short and full times in Seattle', () => {
    expect(shortTime(seven)).toBe('7 pm');
    expect(shortTime('2026-12-04T03:30:00Z')).toBe('7:30 pm');
    expect(fullTime(seven)).toBe('7:00 pm');
    expect(shortDate(seven)).toBe('thursday, dec 3');
  });
  it('says tonight, today, tomorrow or the date', () => {
    const now = new Date('2026-12-03T20:00:00Z'); // noon in Seattle
    expect(dayWord(seven, now)).toBe('tonight');
    expect(dayWord('2026-12-03T21:00:00Z', now)).toBe('today');
    expect(dayWord('2026-12-05T03:00:00Z', now)).toBe('tomorrow');
    expect(dayWord('2026-12-06T03:00:00Z', now)).toBe('saturday, dec 5');
  });
});

const page = (over: Partial<OpenJamPage> = {}): OpenJamPage => ({
  id: 'j',
  what: 'groove, anything',
  words: null,
  status: 'forming',
  starts_at: '2026-12-04T03:00:00Z',
  end_at: '2026-12-04T06:00:00Z',
  fizzles_at: '2026-12-04T03:30:00Z',
  ended_at: null,
  area: 'ballard',
  open_to_everyone: false,
  invite_open: true,
  invite_token: null,
  step: 1,
  starter: { id: 'jo', name: 'Jo' },
  you: null,
  place: null,
  lineup: [{ user_id: 'jo', name: 'Jo', role: 'starter', instrument: 'drums', joined_at: '', friend: true }],
  needs: [
    { instrument_id: 3, instrument: 'bass', spots: 1, filled: 0 },
    { instrument_id: 4, instrument: 'keys', spots: 2, filled: 1 },
  ],
  offers: [],
  ...over,
});

const place = { id: 'p', name: 'jo’s garage', kind: 'home' as const, house_rules: {}, host: null, max_players: null, max_listeners: null, max_total: null };

describe('tracker: 1 forming, 2 place, 3 on', () => {
  it('is forming with one player, even with a listener', () => {
    const j = page({ lineup: [...page().lineup, { user_id: 'lee', name: 'Lee', role: 'listener', instrument: null, joined_at: '', friend: false }] });
    expect(tracker(j)).toEqual({ now: 1, done: { forming: false, place: false, on: false } });
  });
  it('waits on a place once two play', () => {
    const j = page({ lineup: [...page().lineup, { user_id: 'maya', name: 'Maya', role: 'player', instrument: 'bass', joined_at: '', friend: true }] });
    expect(tracker(j).now).toBe(2);
  });
  it('keeps forming as the step when a place came first', () => {
    expect(tracker(page({ place })).now).toBe(1);
    expect(tracker(page({ place })).done.place).toBe(true);
  });
  it('is all done once on', () => {
    expect(tracker(page({ status: 'on', place })).now).toBe(4);
  });
});

it('lists open spots per instrument', () => {
  expect(openSpots(page()).map((s) => s.instrument)).toEqual(['bass', 'keys']);
});

describe('sign-up checks', () => {
  it('reads US numbers however they are typed', () => {
    expect(usPhone('(206) 555-0142')).toBe('+12065550142');
    expect(usPhone('1 206 555 0142')).toBe('+12065550142');
    expect(usPhone('555-0142')).toBeNull();
    expect(showPhone('+12065550142')).toBe('+1 206 555 0142');
  });
  it('accepts sensible birth years', () => {
    const now = new Date('2026-12-03');
    expect(okBirthYear(1991, now)).toBe(true);
    expect(okBirthYear(2020, now)).toBe(false);
    expect(okBirthYear(1890, now)).toBe(false);
  });
});
