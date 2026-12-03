import { describe, expect, it } from 'vitest';
import { summariseFares, zonesOf, ticketAdvice, formatMoney } from '@/domain/fares';
import { labelItineraries } from '@/domain/ranking';
import { connectionRisks, tripStatus, freshness } from '@/domain/realtime';
import { dedupeDepartures, upcoming } from '@/domain/departures';
import type { Departure } from '@/domain/types';
import { fare, itin, leg, walk } from './factories';

const T = '2026-12-03T09:00:00+02:00';
const at = (min: number) => new Date(Date.parse(T) + min * 60_000).toISOString();

describe('fares', () => {
  it('reads zones from HSL product IDs only', () => {
    expect(zonesOf('HSL:ABC')).toBe('ABC');
    expect(zonesOf('HSL:AB')).toBe('AB');
    expect(zonesOf('FOLI:single')).toBeUndefined();
  });
  it('counts one ticket once when it covers a transfer', () => {
    const it1 = itin([leg({ at: T, min: 10, fares: [fare('u1', 3.2)] }), leg({ at: at(12), min: 10, fares: [fare('u1', 3.2)] })]);
    expect(summariseFares(it1)).toMatchObject({ status: 'complete', total: 3.2, tickets: [{ legs: [0, 1], amount: 3.2 }] });
  });
  it('adds separate tickets for separate operators', () => {
    const it1 = itin([leg({ at: T, min: 10, fares: [fare('u1', 3.2)] }), leg({ at: at(12), min: 60, fares: [fare('u2', 12.5, { productId: 'MATKA:x' })] })]);
    expect(summariseFares(it1)).toMatchObject({ status: 'complete', total: 15.7 });
  });
  it('is partial when any ride has no price', () => {
    const it1 = itin([leg({ at: T, min: 10, fares: [fare('u1', 3.2)] }), leg({ at: at(12), min: 60, fares: [] })]);
    expect(summariseFares(it1)).toMatchObject({ status: 'partial', unknownLegs: [1] });
  });
  it('is partial when a ride has several different standard prices', () => {
    const it1 = itin([leg({ at: T, min: 10, fares: [fare('u1', 3.2), fare('u2', 2.8, { productId: 'HSL:A' })] })]);
    expect(summariseFares(it1).status).toBe('partial');
  });
  it('ignores non-default rider categories', () => {
    const it1 = itin([leg({ at: T, min: 10, fares: [fare('u1', 3.2), fare('u2', 1.6, { defaultRider: false, riderCategory: 'child' })] })]);
    expect(summariseFares(it1)).toMatchObject({ status: 'complete', total: 3.2 });
  });
  it('has no fare for walk-only trips', () => expect(summariseFares(itin([walk(T, 20)]))).toEqual({ status: 'none' }));
  it('formats money per language', () => {
    expect(formatMoney(4.5, 'EUR', 'en')).toBe('€4.50');
    expect(formatMoney(4.5, 'EUR', 'fi').replace(/\s/g, ' ')).toBe('4,50 €');
  });
  it('sends HSL rides to the verified HSL page in the right language', () => {
    expect(ticketAdvice(leg({ at: T, min: 5, feed: 'HSL' }), 'sv')).toMatchObject({ seller: 'HSL', url: 'https://www.hsl.fi/sv/biljetter-och-priser', source: 'verified' });
    // Nysse has no Swedish page: falls back to English.
    expect(ticketAdvice(leg({ at: T, min: 5, feed: 'tampere' }), 'sv')?.url).toBe('https://www.nysse.fi/en/tickets-and-fares.html');
  });
  it('labels unverified operator links as coming from the feed', () => {
    expect(ticketAdvice(leg({ at: T, min: 5, feed: 'MATKA', agency: { name: 'OnniBus', url: 'https://www.onnibus.com' } }), 'en')).toMatchObject({ source: 'feed', seller: 'OnniBus' });
  });
});

describe('ranking', () => {
  const fast = itin([leg({ at: T, min: 10 }), leg({ at: at(12), min: 10 }), leg({ at: at(24), min: 6 })]); // arrives +30, 2 changes
  const calm = itin([leg({ at: at(2), min: 31 })]); // arrives +33, 0 changes
  const late = itin([leg({ at: at(20), min: 30 })]);

  it('recommends a slightly later trip with fewer changes and explains why', () => {
    const labels = labelItineraries([fast, calm, late]);
    expect(labels.get(calm.key)).toEqual([{ kind: 'recommended', reason: { key: 'balance', laterMin: 3, fewerChanges: 2, lessWalkMin: 0 } }]);
    expect(labels.get(fast.key)?.[0]).toMatchObject({ kind: 'fastest', reason: { key: 'arrives-first' } });
  });
  it('only says cheapest when every fare is known and prices differ', () => {
    const a = itin([leg({ at: T, min: 20, fares: [fare('a', 3.2)] })]);
    const b = itin([leg({ at: T, min: 25, fares: [fare('b', 4.5)] })]);
    expect([...labelItineraries([a, b]).values()].flat().some(l => l.kind === 'cheapest')).toBe(true);
    const c = itin([leg({ at: T, min: 25, fares: [] })]);
    expect([...labelItineraries([a, c]).values()].flat().some(l => l.kind === 'cheapest')).toBe(false);
  });
  it('never labels a cancelled trip', () => {
    const x = itin([leg({ at: T, min: 10, realtime: 'cancelled' })]);
    expect(labelItineraries([x, late]).get(x.key)).toEqual([]);
  });
});

describe('realtime', () => {
  it('flags a missed connection', () => {
    const legs = [leg({ at: T, min: 10, end: { scheduled: at(10), estimated: at(16), delaySec: 360 } }), walk(at(10), 3), leg({ at: at(15), min: 10 })];
    expect(connectionRisks(legs)).toEqual([{ from: 0, to: 2, spareMin: -4 }]);
  });
  it('ignores staying on the same vehicle', () => {
    expect(connectionRisks([leg({ at: T, min: 10 }), leg({ at: at(10), min: 10, interlined: true })])).toEqual([]);
  });
  it('reports delays of 2 min or more', () => {
    const it1 = itin([leg({ at: T, min: 10, realtime: 'live', start: { scheduled: T, estimated: at(3), delaySec: 180 } })]);
    expect(tripStatus(it1)).toEqual({ kind: 'delayed', minutes: 3, mode: 'BUS' });
  });
  it('stops calling data live after 90 s', () => {
    expect(freshness(Date.now() - 30_000)).toBe('live');
    expect(freshness(Date.now() - 120_000)).toBe('stale');
  });
});

describe('departures', () => {
  const base = { stop: { id: 'FOLI:1902', name: 'Kauppatori' }, line: '1', mode: 'BUS' as const, headsign: 'Lentoasema', tripId: 'FOLI:t1' };
  it('merges the live and scheduled copies of one trip across midnight', () => {
    // Real case seen on 3 Dec 2026: live copy on the next service day, 24 h lower.
    const list = [
      { ...base, at: 1796249700000, scheduledAt: 1796249700000, status: 'live' as const, serviceDay: 1796248800, scheduledSec: 87300, realtimeSec: 900 },
      { ...base, at: 1796249700000, scheduledAt: 1796249700000, status: 'scheduled' as const, serviceDay: 1796162400, scheduledSec: 87300, realtimeSec: 87300 },
    ];
    const out = dedupeDepartures(list);
    expect(out).toHaveLength(1);
    expect(out[0]!.status).toBe('live');
  });
  it('drops departures that left over a minute ago and sorts', () => {
    const d = (at: number): Departure => ({ ...base, at, scheduledAt: at, status: 'scheduled' });
    expect(upcoming([d(5_000_000), d(1_000_000), d(4_000_000)], 2_000_000).map(x => x.at)).toEqual([4_000_000, 5_000_000]);
  });
});

import { aliasQuery } from '@/domain/geocode-rank';
describe('aliasQuery', () => {
  it('maps English names missing from the data', () => {
    expect(aliasQuery('Senate Square')).toBe('Senaatintori');
    expect(aliasQuery('Helsinki Central Library Oodi')).toBe('Oodi');
    expect(aliasQuery('Kamppi')).toBe('Kamppi');
  });
});

import { dedupeItineraries } from '@/domain/dedupe';
describe('dedupeItineraries', () => {
  const T = (hm: string) => `2026-12-04T${hm}:00+02:00`;
  const train = leg({ at: T('08:12'), min: 32, mode: 'RAIL', route: { shortName: 'P', id: 'HSL:3002P' }, from: { name: 'Lentoasema', lat: 60.3, lon: 24.9, stopId: 'HSL:1' } });
  const walkEnd = (min: number) => itin([walk(T('08:03'), 9), train, walk(T('08:44'), min)]);
  const metroEnd = itin([walk(T('08:03'), 9), train, walk(T('08:44'), 5), leg({ at: T('08:51'), min: 1, mode: 'SUBWAY', route: { shortName: 'M2' } }), walk(T('08:52'), 1)]);
  it('keeps the option with fewer changes when arrivals are within 2 min', () => {
    const out = dedupeItineraries([metroEnd, walkEnd(10)]);
    expect(out).toHaveLength(1);
    expect(out[0]!.transfers).toBe(0);
  });
  it('prefers less walking when asked', () => {
    expect(dedupeItineraries([metroEnd, walkEnd(10)], { lessWalking: true })[0]!.transfers).toBe(1);
  });
  it('keeps both when one is clearly faster', () => {
    expect(dedupeItineraries([metroEnd, walkEnd(21)])).toHaveLength(2);
  });
});

describe('alerts in effect for a journey', async () => {
  const { alertApplies, splitAlerts } = await import('@/domain/alerts');
  const base = { id: 'a', header: 'h', description: '', severity: 'warning' as const };
  const trip = ['2026-12-03T08:00:00+02:00', '2026-12-03T09:00:00+02:00'] as const;
  it('no periods means current', () => expect(alertApplies({ ...base, periods: [] }, ...trip)).toBe(true));
  it('a period next week does not apply today', () => expect(alertApplies({ ...base, periods: [{ start: '2026-12-07T00:00:00+02:00', end: '2026-12-08T00:00:00+02:00' }] }, ...trip)).toBe(false));
  it('an open-ended period that has started applies', () => expect(alertApplies({ ...base, periods: [{ start: '2026-12-01T00:00:00+02:00' }] }, ...trip)).toBe(true));
  it('splits and sorts by severity', () => {
    const r = splitAlerts([{ ...base, id: 'i', severity: 'info', periods: [] }, { ...base, id: 's', severity: 'severe', periods: [] }, { ...base, id: 'f', periods: [{ start: '2027-01-01T00:00:00Z' }] }], ...trip);
    expect(r.now.map(a => a.id)).toEqual(['s', 'i']);
    expect(r.later.map(a => a.id)).toEqual(['f']);
  });
});
