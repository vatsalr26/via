import type { FareProductUse, Itinerary, Leg } from '@/domain/types';

// Test-only builders. Real recorded API responses live in tests/fixtures.

let n = 0;
export function leg(p: Partial<Leg> & { at: string; min: number }): Leg {
  const start = new Date(p.at).toISOString();
  const end = new Date(Date.parse(p.at) + p.min * 60_000).toISOString();
  const { at: _at, min: _min, ...rest } = p;
  return {
    mode: 'BUS', transit: true,
    from: { name: 'A', lat: 60, lon: 24 }, to: { name: 'B', lat: 60.1, lon: 24.1 },
    start: { scheduled: start }, end: { scheduled: end },
    duration: p.min * 60, distance: 1000, realtime: 'scheduled', steps: [], stops: [], alerts: [], fares: [],
    ...rest,
  };
}

export const walk = (at: string, min: number) => leg({ at, min, mode: 'WALK', transit: false });

export function itin(legs: Leg[], extra: Partial<Itinerary> = {}): Itinerary {
  const start = legs[0]!.start.scheduled, end = legs.at(-1)!.end.scheduled;
  return {
    key: `k${n++}`, start, end, duration: (Date.parse(end) - Date.parse(start)) / 1000,
    walkDistance: 0, walkTime: legs.filter(l => !l.transit).reduce((s, l) => s + l.duration, 0),
    transfers: Math.max(0, legs.filter(l => l.transit).length - 1), legs, ...extra,
  };
}

export const fare = (useId: string, amount: number | undefined, extra: Partial<FareProductUse> = {}): FareProductUse => ({
  useId, productId: 'HSL:AB', name: 'regular', amount, currency: amount == null ? undefined : 'EUR', defaultRider: true, ...extra,
});
