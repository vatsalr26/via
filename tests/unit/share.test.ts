import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, decodeTrip, encodeTrip, paramsToSearch, searchToParams } from '@/domain/share';
import { toICS } from '@/domain/ics';
import { pickLocale } from '@/i18n';
import type { Place } from '@/domain/types';

const kamppi: Place = { name: 'Kamppi', label: 'Kamppi, Helsinki', kind: 'station', lat: 60.1696, lon: 24.9334, stopId: 'HSL:1000201' };
const tikk: Place = { name: 'Tikkurila', label: 'Tikkurila', kind: 'station', lat: 60.2922, lon: 25.0441 };

describe('search links', () => {
  it('round-trips a full search', () => {
    const s = { from: tikk, to: kamppi, when: { type: 'arrive' as const, at: '2026-12-03T09:00' }, prefs: { ...DEFAULT_PREFS, wheelchair: true, modes: ['RAIL' as const, 'BUS' as const], bike: 'own' as const } };
    const back = paramsToSearch(new URLSearchParams(searchToParams(s).toString()));
    expect(back.when).toEqual(s.when);
    expect(back.prefs).toEqual(s.prefs);
    expect(back.to).toMatchObject({ name: 'Kamppi', stopId: 'HSL:1000201', lat: 60.1696 });
  });
  it('keeps names that contain commas', () => {
    const p = { ...kamppi, name: 'Tampere, linja-autoasema', stopId: undefined };
    expect(paramsToSearch(searchToParams({ from: p, to: null, when: { type: 'now' }, prefs: DEFAULT_PREFS })).from?.name).toBe('Tampere, linja-autoasema');
  });
  it('ignores junk', () => {
    const s = paramsToSearch(new URLSearchParams('from=999,1,x,Nowhere&depart=tomorrow&m=SPACESHIP'));
    expect(s.from).toBeNull();
    expect(s.when).toEqual({ type: 'now' });
    expect(s.prefs).toEqual(DEFAULT_PREFS);
  });
  it('round-trips a multi-city plan with non-ASCII names', () => {
    const t = { stops: [{ place: { ...kamppi, name: 'Helsinki' }, day: '2026-12-10', after: '09:00' }, { place: { ...tikk, name: 'Jyväskylä' }, day: '2026-12-12' }, { place: { ...tikk, name: 'Åbo' } }] };
    const d = decodeTrip(encodeTrip(t));
    expect(d?.stops.map(s => s.place.name)).toEqual(['Helsinki', 'Jyväskylä', 'Åbo']);
    expect(d?.stops[0]).toMatchObject({ day: '2026-12-10', after: '09:00' });
    expect(decodeTrip('%%%')).toBeNull();
  });
});

describe('calendar export', () => {
  it('writes UTC times, escapes text and folds long lines', () => {
    const ics = toICS([{ uid: 'a', start: '2026-12-03T09:00:00+02:00', end: '2026-12-03T11:10:00+02:00', title: 'Helsinki → Tampere, IC 43', description: 'Platform 9; one ticket, VR. '.repeat(4) }], '2026-12-01T00:00:00Z');
    expect(ics).toContain('DTSTART:20261203T070000Z');
    expect(ics).toContain('SUMMARY:Helsinki → Tampere\\, IC 43');
    expect(ics).toContain('Platform 9\\; one ticket');
    expect(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe('language choice', () => {
  it('prefers the cookie, then the browser, then English', () => {
    expect(pickLocale('sv', 'fi-FI')).toBe('sv');
    expect(pickLocale(undefined, 'de-DE,fi;q=0.8')).toBe('fi');
    expect(pickLocale('xx', 'de')).toBe('en');
  });
});

describe('retag (saved place labels)', async () => {
  const { retag } = await import('@/lib/storage');
  const p = (name: string, tag?: 'home' | 'work') => ({ lat: 60, lon: 24, kind: 'address' as const, name, label: name, ...(tag ? { tag } : {}) });
  it('moves a label to the chosen place and keeps the order', () => {
    const out = retag([p('A', 'home'), p('B'), p('C', 'work')], 1, 'home');
    expect(out.map(x => [x.name, x.tag])).toEqual([['A', undefined], ['B', 'home'], ['C', 'work']]);
  });
  it('clears a label', () => {
    expect(retag([p('A', 'work')], 0, '')[0]).not.toHaveProperty('tag');
  });
});
