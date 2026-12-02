import { describe, expect, it } from 'vitest';
import { parseDurationSec, helsinkiLocalToISO, toHelsinkiLocal, formatClock, minutesUntil, helsinkiOffsetMin, splitDuration } from './time';

describe('parseDurationSec', () => {
  it.each([
    ['PT0S', 0], ['PT1M30S', 90], ['-PT20S', -20], ['PT2H', 7200], ['P1DT1H', 90000], ['PT-5M', -300], ['PT1.5S', 2],
  ])('%s -> %d', (iso, sec) => expect(parseDurationSec(iso)).toBe(sec));
  it.each(['', 'P', 'PT', '5 min', null, undefined])('rejects %s', v => expect(parseDurationSec(v)).toBeNull());
});

describe('Helsinki time', () => {
  it('uses +02:00 in winter and +03:00 in summer', () => {
    expect(helsinkiLocalToISO('2026-12-03T09:00')).toBe('2026-12-03T09:00:00+02:00');
    expect(helsinkiLocalToISO('2026-07-01T09:00')).toBe('2026-07-01T09:00:00+03:00');
  });
  it('moves a time in the spring gap one hour later (29 Mar 2026, 03:00 -> 04:00)', () => {
    expect(helsinkiLocalToISO('2026-03-29T03:30')).toBe('2026-03-29T04:30:00+03:00');
    expect(helsinkiLocalToISO('2026-03-29T02:59')).toBe('2026-03-29T02:59:00+02:00');
  });
  it('uses the first of the two autumn 03:30s (25 Oct 2026)', () => {
    expect(helsinkiLocalToISO('2026-10-25T03:30')).toBe('2026-10-25T03:30:00+03:00');
    expect(helsinkiLocalToISO('2026-10-25T04:30')).toBe('2026-10-25T04:30:00+02:00');
  });
  it('round-trips through local time', () => {
    for (const l of ['2026-01-01T00:00', '2026-03-29T04:00', '2026-10-25T02:15', '2026-12-31T23:59']) expect(toHelsinkiLocal(helsinkiLocalToISO(l))).toBe(l);
  });
  it('formats clock times in Helsinki whatever the input offset', () => {
    expect(formatClock('2026-12-03T07:05:00Z')).toBe('09:05');
    expect(formatClock('2026-12-03T23:30:00Z')).toBe('01:30');
  });
  it('knows the offset', () => {
    expect(helsinkiOffsetMin(new Date('2026-12-03T12:00:00Z'))).toBe(120);
    expect(helsinkiOffsetMin(new Date('2026-06-03T12:00:00Z'))).toBe(180);
  });
  it('counts whole minutes until a departure, rounding down', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(minutesUntil('2026-12-03T10:04:59Z', now)).toBe(4);
    expect(minutesUntil('2026-12-03T09:59:30Z', now)).toBe(-1);
  });
  it('splits durations', () => expect(splitDuration(6000)).toEqual({ h: 1, m: 40 }));
});
