import type { Departure } from './types';

/**
 * Digitransit can list one trip twice at a stop: a live copy and a scheduled copy. Past
 * midnight the live copy may carry the next service day with a departure time 24 h lower,
 * so the key compares scheduled instants with whole days taken out of the delay.
 */
export function dedupeDepartures(list: (Departure & { serviceDay: number; scheduledSec: number; realtimeSec: number })[]): Departure[] {
  const byKey = new Map<string, Departure & { serviceDay: number; scheduledSec: number; realtimeSec: number }>();
  for (const d of list) {
    const shift = Math.round((d.realtimeSec - d.scheduledSec) / 86400) * 86400;
    const key = [d.stop.id, d.tripId ?? `${d.line}|${d.headsign}`, d.serviceDay + d.scheduledSec + shift].join('|');
    const prev = byKey.get(key);
    if (!prev || (prev.status === 'scheduled' && d.status !== 'scheduled')) byKey.set(key, d);
  }
  return [...byKey.values()].map(({ serviceDay: _a, scheduledSec: _b, realtimeSec: _c, ...d }) => d);
}

/** Upcoming departures, soonest first. Drops ones that left more than a minute ago. */
export function upcoming(list: Departure[], now = Date.now(), max = 20): Departure[] {
  return list.filter(d => d.at > now - 60_000).sort((a, b) => a.at - b.at || a.line.localeCompare(b.line)).slice(0, max);
}
