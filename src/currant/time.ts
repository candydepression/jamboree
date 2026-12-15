// Times as the app writes them: lowercase, Seattle time. "7 pm", "7:30 pm", "7:00 pm" (in fact
// cells), "tonight" / "tomorrow" / "fri, dec 5". Matches the database's own push texts (private.hm).

export const ZONE = 'America/Los_Angeles';

function parts(iso: string | Date, zone = ZONE) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    weekday: 'long', // full day names everywhere (Sido, 2026-12-14)
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? '';
  return {
    y: Number(get('year')),
    mon: get('month').toLowerCase(),
    day: Number(get('day')),
    wd: get('weekday').toLowerCase(),
    h: Number(get('hour')),
    m: get('minute'),
    ap: get('dayPeriod').toLowerCase(),
  };
}

/** "7 pm" or "7:30 pm" — the short form, for labels and sentences. */
export function shortTime(iso: string | Date, zone = ZONE): string {
  const p = parts(iso, zone);
  return p.m === '00' ? `${p.h} ${p.ap}` : `${p.h}:${p.m} ${p.ap}`;
}

/** "7:00 pm" — always with minutes, for fact cells where times line up. */
export function fullTime(iso: string | Date, zone = ZONE): string {
  const p = parts(iso, zone);
  return `${p.h}:${p.m} ${p.ap}`;
}

/** Calendar-day key in Seattle, e.g. "2026-12-03", for comparing days. */
export function dayKey(iso: string | Date, zone = ZONE): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** "wed, dec 3" */
export function shortDate(iso: string | Date, zone = ZONE): string {
  const p = parts(iso, zone);
  return `${p.wd}, ${p.mon} ${p.day}`;
}

/** "tonight" / "today" / "tomorrow" / "friday, dec 5", relative to now. Evening starts at 5 pm. */
export function dayWord(iso: string | Date, now: Date = new Date(), zone = ZONE): string {
  const k = dayKey(iso, zone);
  if (k === dayKey(now, zone)) {
    const p = parts(iso, zone);
    const hour24 = (p.h % 12) + (p.ap === 'pm' ? 12 : 0);
    return hour24 >= 17 ? 'tonight' : 'today';
  }
  const tomorrow = new Date(now.getTime() + 86_400_000);
  if (k === dayKey(tomorrow, zone)) return 'tomorrow';
  return shortDate(iso, zone);
}

/** "8:00" — the clock time for lists, titles and sentences (docs/look, Words). Morning jams need
 *  "am" somewhere else, see `isMorning`. */
export function clock(iso: string | Date, zone = ZONE): string {
  const p = parts(iso, zone);
  return `${p.h}:${p.m}`;
}

/** Before noon, so the line under the name says "am". */
export function isMorning(iso: string | Date, zone = ZONE): boolean {
  return parts(iso, zone).ap === 'am';
}
