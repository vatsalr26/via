import type { Itinerary, Leg } from './types';

/** Data older than this is no longer called "live" in the UI. */
export const LIVE_MAX_AGE_MS = 90_000;

export type Freshness = 'live' | 'stale';
export const freshness = (fetchedAt: string | number, now = Date.now()): Freshness =>
  now - new Date(fetchedAt).getTime() <= LIVE_MAX_AGE_MS ? 'live' : 'stale';

/** Departure delay of the first ride, in whole minutes (positive = late). */
export function firstRideDelayMin(it: Itinerary): number | null {
  const l = it.legs.find(x => x.transit);
  if (!l || l.start.delaySec == null) return null;
  return Math.round(l.start.delaySec / 60);
}

export type TripStatus =
  | { kind: 'cancelled' }
  | { kind: 'delayed'; minutes: number; mode: Leg['mode'] }
  | { kind: 'on-time' }
  | { kind: 'scheduled' }
  | { kind: 'no-rides' };

/** Headline status for a result row. Delays of 2 min or more count as late. */
export function tripStatus(it: Itinerary): TripStatus {
  const rides = it.legs.filter(l => l.transit);
  if (!rides.length) return { kind: 'no-rides' };
  if (rides.some(l => l.realtime === 'cancelled')) return { kind: 'cancelled' };
  const late = rides.map(l => ({ l, d: Math.max(l.start.delaySec ?? 0, l.end.delaySec ?? 0) })).sort((a, b) => b.d - a.d)[0]!;
  if (late.d >= 120) return { kind: 'delayed', minutes: Math.round(late.d / 60), mode: late.l.mode };
  return rides.some(l => l.realtime === 'live') ? { kind: 'on-time' } : { kind: 'scheduled' };
}

export interface ConnectionRisk {
  /** Index of the ride that arrives. */
  from: number;
  /** Index of the ride to catch. */
  to: number;
  /** Minutes to spare after walking between them (negative = missed). */
  spareMin: number;
}

/**
 * Connections that are at risk: the time from arriving to the next departure, minus the walk
 * between them, is under `minSpareMin` (default 2 min).
 */
export function connectionRisks(legs: Leg[], minSpareMin = 2): ConnectionRisk[] {
  const out: ConnectionRisk[] = [];
  legs.forEach((l, i) => {
    if (!l.transit) return;
    const j = legs.findIndex((x, k) => k > i && x.transit);
    if (j < 0) return;
    const next = legs[j]!;
    if (next.interlined) return;
    const walkMin = legs.slice(i + 1, j).reduce((s, x) => s + x.duration / 60, 0);
    const arrive = Date.parse(l.end.estimated ?? l.end.scheduled);
    const depart = Date.parse(next.start.estimated ?? next.start.scheduled);
    const spare = (depart - arrive) / 60_000 - walkMin;
    if (spare < minSpareMin) out.push({ from: i, to: j, spareMin: Math.floor(spare) });
  });
  return out;
}
